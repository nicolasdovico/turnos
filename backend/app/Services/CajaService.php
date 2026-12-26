<?php

namespace App\Services;

use App\Models\CajaSesion;
use App\Models\EquipoTorneo;
use App\Models\Turno;
use App\Models\Venta;
use Carbon\Carbon;
use DomainException;
use Illuminate\Support\Facades\DB;

class CajaService
{
    /**
     * Open a new cash register session for a user in the current tenant.
     */
    public function abrirCaja(int $usuarioId, float $montoApertura): CajaSesion
    {
        $sesionAbierta = CajaSesion::where('estado', 'abierta')->first();
        if ($sesionAbierta) {
            throw new DomainException('Ya existe una sesión de caja abierta para este complejo.');
        }

        return CajaSesion::create([
            'usuario_id' => $usuarioId,
            'monto_apertura' => $montoApertura,
            'fecha_apertura' => now(),
            'estado' => 'abierta',
        ]);
    }

    /**
     * Close a cash register session performing a blind count calculation.
     */
    public function cerrarCaja(
        int $cajaSesionId,
        float $montoCierreDeclarado,
        ?string $notas = null
    ): CajaSesion {
        return DB::transaction(function () use ($cajaSesionId, $montoCierreDeclarado, $notas) {
            $sesion = CajaSesion::where('id', $cajaSesionId)->lockForUpdate()->first();
            if (!$sesion) {
                throw new DomainException('La sesión de caja no fue encontrada.');
            }

            if ($sesion->estado !== 'abierta') {
                throw new DomainException('La sesión de caja ya se encuentra cerrada.');
            }

            $ahora = now();

            // Calculate POS sales during session
            $totalVentasEfectivo = (float) Venta::where('created_at', '>=', $sesion->fecha_apertura)
                ->where('created_at', '<=', $ahora)
                ->where('estado', 'completada')
                ->where('tipo_pago', 'efectivo')
                ->sum('total');

            $totalVentasDigitales = (float) Venta::where('created_at', '>=', $sesion->fecha_apertura)
                ->where('created_at', '<=', $ahora)
                ->where('estado', 'completada')
                ->where('tipo_pago', '!=', 'efectivo')
                ->sum('total');

            // Calculate court reservations confirmed or cancelled with penalty during session
            $totalIngresosTurnos = (float) Turno::where('created_at', '>=', $sesion->fecha_apertura)
                ->where('created_at', '<=', $ahora)
                ->where(function ($q) {
                    $q->whereIn('estado', ['reservado', 'confirmado', 'pagado'])
                      ->orWhere(function ($sub) {
                          $sub->where('estado', 'cancelado')
                              ->where('estado_pago', 'retenido_penalidad');
                      });
                })
                ->get()
                ->sum(function ($t) {
                    if ($t->estado === 'cancelado' && $t->estado_pago === 'retenido_penalidad') {
                        return (float) $t->monto_pagado;
                    }
                    // Si se cobró seña o total en mostrador/caja, computar el monto cobrado; de lo contrario si está completamente pago
                    return (float) ($t->monto_pagado > 0 ? $t->monto_pagado : ($t->estado_pago === 'pagado' ? $t->precio : 0.00));
                });

            $totalIngresosTorneos = (float) EquipoTorneo::whereNotNull('pagado_at')
                ->where('pagado_at', '>=', $sesion->fecha_apertura)
                ->where('pagado_at', '<=', $ahora)
                ->where('monto_pagado', '>', 0)
                ->sum('monto_pagado');

            $totalTorneosEfectivo = (float) EquipoTorneo::whereNotNull('pagado_at')
                ->where('pagado_at', '>=', $sesion->fecha_apertura)
                ->where('pagado_at', '<=', $ahora)
                ->where('monto_pagado', '>', 0)
                ->whereRaw("LOWER(COALESCE(metodo_pago, '')) = 'efectivo'")
                ->sum('monto_pagado');

            $totalEsperadoEfectivo = round((float) $sesion->monto_apertura + $totalVentasEfectivo + $totalTorneosEfectivo, 2);
            $diferencia = round($montoCierreDeclarado - $totalEsperadoEfectivo, 2);

            $sesion->update([
                'monto_cierre_declarado' => $montoCierreDeclarado,
                'fecha_cierre' => $ahora,
                'total_ventas_efectivo' => $totalVentasEfectivo,
                'total_ventas_digitales' => $totalVentasDigitales,
                'total_ingresos_turnos' => $totalIngresosTurnos,
                'total_ingresos_torneos' => $totalIngresosTorneos,
                'total_esperado_efectivo' => $totalEsperadoEfectivo,
                'diferencia' => $diferencia,
                'notas_cierre' => $notas,
                'estado' => 'cerrada',
            ]);

            return $sesion->fresh();
        });
    }

    /**
     * Get aggregated daily cash summary.
     */
    public function obtenerResumenDiario(?string $fecha = null): array
    {
        $fechaCarbon = $fecha ? Carbon::parse($fecha) : Carbon::today();
        $fechaInicio = $fechaCarbon->copy()->startOfDay();
        $fechaFin = $fechaCarbon->copy()->endOfDay();

        $sesiones = CajaSesion::where(function ($q) use ($fechaInicio, $fechaFin) {
                $q->whereBetween('fecha_apertura', [$fechaInicio, $fechaFin])
                  ->orWhereBetween('fecha_cierre', [$fechaInicio, $fechaFin]);
            })
            ->with('usuario')
            ->orderBy('fecha_apertura', 'desc')
            ->get();

        $totalVentasEfectivo = (float) Venta::whereBetween('created_at', [$fechaInicio, $fechaFin])
            ->where('estado', 'completada')
            ->where('tipo_pago', 'efectivo')
            ->sum('total');

        $totalVentasDigitales = (float) Venta::whereBetween('created_at', [$fechaInicio, $fechaFin])
            ->where('estado', 'completada')
            ->where('tipo_pago', '!=', 'efectivo')
            ->sum('total');

        $totalTurnos = (float) Turno::whereBetween('created_at', [$fechaInicio, $fechaFin])
            ->where(function ($q) {
                $q->whereIn('estado', ['reservado', 'confirmado', 'pagado'])
                  ->orWhere(function ($sub) {
                      $sub->where('estado', 'cancelado')
                          ->where('estado_pago', 'retenido_penalidad');
                  });
            })
            ->get()
            ->sum(function ($t) {
                if ($t->estado === 'cancelado' && $t->estado_pago === 'retenido_penalidad') {
                    return (float) $t->monto_pagado;
                }
                return (float) ($t->monto_pagado > 0 ? $t->monto_pagado : ($t->estado_pago === 'pagado' ? $t->precio : 0.00));
            });

        $totalTorneos = (float) EquipoTorneo::whereNotNull('pagado_at')
            ->whereBetween('pagado_at', [$fechaInicio, $fechaFin])
            ->where('monto_pagado', '>', 0)
            ->sum('monto_pagado');

        $totalAperturas = (float) $sesiones->sum('monto_apertura');
        $totalDeclarado = (float) $sesiones->where('estado', 'cerrada')->sum('monto_cierre_declarado');
        $totalDiferencias = (float) $sesiones->where('estado', 'cerrada')->sum('diferencia');

        return [
            'fecha' => $fechaCarbon->format('Y-m-d'),
            'total_ingresos_brutos' => round($totalVentasEfectivo + $totalVentasDigitales + $totalTurnos + $totalTorneos, 2),
            'total_ventas_pos' => round($totalVentasEfectivo + $totalVentasDigitales, 2),
            'total_ventas_efectivo' => round($totalVentasEfectivo, 2),
            'total_ventas_digitales' => round($totalVentasDigitales, 2),
            'total_turnos_reservados' => round($totalTurnos, 2),
            'total_torneos_inscripciones' => round($totalTorneos, 2),
            'total_aperturas' => round($totalAperturas, 2),
            'total_declarado_cierre' => round($totalDeclarado, 2),
            'total_diferencia_neta' => round($totalDiferencias, 2),
            'cantidad_sesiones' => $sesiones->count(),
            'sesiones' => $sesiones,
        ];
    }
}
