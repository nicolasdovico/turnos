<?php

namespace App\Console\Commands;

use App\Models\Turno;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class LiberarTurnosImpagosCommand extends Command
{
    protected $signature = 'turnos:liberar-impagos {--minutos=15 : Minutos de tolerancia antes de liberar}';

    protected $description = 'Libera turnos bloqueados pendientes de pago online que superaron el tiempo de tolerancia';

    public function handle(): int
    {
        $minutos = (int) $this->option('minutos');
        $limite = now()->subMinutes($minutos);

        $turnos = Turno::withoutGlobalScopes()
            ->where('estado', 'bloqueado')
            ->where('estado_pago', 'pendiente')
            ->where(function ($q) {
                $q->whereNull('motivo_cancelacion')->orWhere('motivo_cancelacion', '');
            })
            ->where('updated_at', '<=', $limite)
            ->whereDoesntHave('partidoAbierto')
            ->get();

        $liberados = 0;
        foreach ($turnos as $turno) {
            $turno->estado = 'disponible';
            $turno->cliente_id = null;
            $turno->cliente_nombre = null;
            $turno->cliente_telefono = null;
            $turno->cliente_email = null;
            $turno->metodo_pago = null;
            $turno->monto_pagado = 0;
            $turno->saldo_pendiente = 0;
            $turno->save();
            $liberados++;
        }

        if ($liberados > 0) {
            Log::info("LiberarTurnosImpagosCommand: {$liberados} turno(s) liberados por falta de pago (> {$minutos} min).");
        }

        $this->info("Turnos liberados: {$liberados}");
        return self::SUCCESS;
    }
}
