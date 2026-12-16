<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complejo;
use App\Models\Turno;
use App\Services\MercadoPagoClubService;
use App\Services\WhatsAppEvolutionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class ClubCobrosController extends Controller
{
    public function __construct(
        protected MercadoPagoClubService $mpClubService
    ) {}

    private function resolveAndAuthorize(Request $request, string $subdomain): ?Complejo
    {
        $complejo = Complejo::where('subdominio', $subdomain)->first();
        if (!$complejo) {
            return null;
        }

        $user = $request->user();
        $esStaff = $user && (
            (int) $complejo->user_id === (int) $user->id ||
            in_array($user->role, ['admin', 'admin_club', 'admin_complejo', 'dueno', 'dueño', 'owner', 'superadmin', 'operador'], true)
        );

        return $esStaff ? $complejo : null;
    }

    public function getMetodosCobro(Request $request, string $subdomain): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        return response()->json([
            'transferencia_activa' => (bool) $complejo->transferencia_activa,
            'banco_nombre' => $complejo->banco_nombre,
            'titular_cuenta' => $complejo->titular_cuenta,
            'cbu_cvu' => $complejo->cbu_cvu,
            'alias' => $complejo->alias,
            'instrucciones_transferencia' => $complejo->instrucciones_transferencia,
            'mp_activo' => (bool) $complejo->mp_activo,
            'mp_conectado' => !empty($complejo->mp_access_token),
            'mp_user_id' => $complejo->mp_user_id,
            'mp_token_expires_at' => $complejo->mp_token_expires_at?->toIso8601String(),
        ]);
    }

    public function updateMetodosCobro(Request $request, string $subdomain): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        $validated = $request->validate([
            'transferencia_activa' => 'required|boolean',
            'banco_nombre' => 'nullable|string|max:120',
            'titular_cuenta' => 'nullable|string|max:150',
            'cbu_cvu' => 'nullable|string|max:40',
            'alias' => 'nullable|string|max:80',
            'instrucciones_transferencia' => 'nullable|string|max:500',
        ]);

        $complejo->transferencia_activa = (bool) $validated['transferencia_activa'];
        $complejo->banco_nombre = $validated['banco_nombre'] ?? null;
        $complejo->titular_cuenta = $validated['titular_cuenta'] ?? null;
        $complejo->cbu_cvu = $validated['cbu_cvu'] ?? null;
        $complejo->alias = $validated['alias'] ?? null;
        $complejo->instrucciones_transferencia = $validated['instrucciones_transferencia'] ?? null;
        $complejo->save();

        return response()->json([
            'message' => 'Métodos de cobro actualizados correctamente.',
            'transferencia_activa' => (bool) $complejo->transferencia_activa,
            'banco_nombre' => $complejo->banco_nombre,
            'titular_cuenta' => $complejo->titular_cuenta,
            'cbu_cvu' => $complejo->cbu_cvu,
            'alias' => $complejo->alias,
            'instrucciones_transferencia' => $complejo->instrucciones_transferencia,
        ]);
    }

    public function getMpAuthUrl(Request $request, string $subdomain): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        try {
            return response()->json([
                'auth_url' => $this->mpClubService->generarAuthUrl($complejo),
            ]);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function oauthCallback(Request $request): RedirectResponse
    {
        $code = (string) $request->query('code', '');
        $state = (string) $request->query('state', '');

        $frontendBase = rtrim(config('app.frontend_url', env('FRONTEND_URL', 'https://turnosflow.com')), '/');

        if (!$code || !$state) {
            return redirect()->away("{$frontendBase}/panel?mp_oauth=error");
        }

        $complejo = $this->mpClubService->procesarOAuthCallback($code, $state);
        if (!$complejo) {
            return redirect()->away("{$frontendBase}/panel?mp_oauth=error");
        }

        $scheme = str_starts_with($frontendBase, 'https://') ? 'https' : 'http';
        $host = parse_url($frontendBase, PHP_URL_HOST) ?: 'turnosflow.com';
        $port = parse_url($frontendBase, PHP_URL_PORT);
        $portSuffix = $port ? ":{$port}" : '';

        return redirect()->away("{$scheme}://{$complejo->subdominio}.{$host}{$portSuffix}/panel?mp_oauth=ok");
    }

    public function desconectarMp(Request $request, string $subdomain): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        $complejo->update([
            'mp_activo' => false,
            'mp_access_token' => null,
            'mp_refresh_token' => null,
            'mp_user_id' => null,
            'mp_token_expires_at' => null,
        ]);

        return response()->json(['message' => 'Cuenta de Mercado Pago desconectada.']);
    }

    public function getTransferenciasPendientes(Request $request, string $subdomain): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        $turnos = Turno::with(['cancha', 'cliente'])
            ->where('complejo_id', $complejo->id)
            ->where('estado_pago', 'pendiente_aprobacion')
            ->whereIn('estado', ['bloqueado', 'reservado'])
            ->orderBy('fecha', 'asc')
            ->orderBy('hora_inicio', 'asc')
            ->get()
            ->map(fn (Turno $t) => [
                'id' => $t->id,
                'fecha' => \Carbon\Carbon::parse($t->fecha)->format('d/m/Y'),
                'hora_inicio' => substr((string) $t->hora_inicio, 0, 5),
                'hora_fin' => substr((string) $t->hora_fin, 0, 5),
                'cancha_nombre' => $t->cancha?->nombre ?? 'Cancha',
                'cliente_nombre' => $t->cliente_nombre ?: ($t->cliente?->name ?? 'Cliente'),
                'cliente_telefono' => $t->cliente_telefono ?: $t->cliente?->telefono,
                'monto' => (float) ($t->monto_transferencia_declarado > 0
                    ? $t->monto_transferencia_declarado
                    : ($t->monto_pagado > 0 ? $t->monto_pagado : $t->precio)),
                'precio_total' => (float) $t->precio,
                'comprobante_url' => $t->comprobante_url ?? null,
                'referencia' => $t->comprobante_referencia ?: ($t->notas ?? null),
            ]);

        return response()->json([
            'data' => $turnos,
            'total' => $turnos->count(),
        ]);
    }

    public function aprobarTransferencia(Request $request, string $subdomain, int $turnoId): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        $validated = $request->validate([
            'monto_aprobado' => 'nullable|numeric|min:0',
        ]);

        $turno = DB::transaction(function () use ($complejo, $turnoId, $validated) {
            $t = Turno::with(['cancha', 'cliente'])
                ->where('complejo_id', $complejo->id)
                ->where('id', $turnoId)
                ->lockForUpdate()
                ->firstOrFail();

            $t->estado = 'reservado';
            if (array_key_exists('monto_aprobado', $validated) && $validated['monto_aprobado'] !== null) {
                $montoAprobado = (float) $validated['monto_aprobado'];
            } elseif ((float) $t->monto_transferencia_declarado > 0) {
                $montoAprobado = (float) $t->monto_transferencia_declarado;
            } elseif ((float) $t->monto_pagado > 0) {
                $montoAprobado = (float) $t->monto_pagado;
            } else {
                $montoAprobado = (float) $t->precio;
            }
            $t->monto_pagado = $montoAprobado;
            $t->saldo_pendiente = max(0, (float) $t->precio - $montoAprobado);
            $t->estado_pago = $t->saldo_pendiente > 0 ? 'parcial' : 'pagado';
            $t->save();

            return $t;
        });

        $telefono = $turno->cliente_telefono ?: $turno->cliente?->telefono;
        $nombre = $turno->cliente_nombre ?: ($turno->cliente?->name ?? 'Jugador');
        $monto = number_format((float) $turno->monto_pagado, 0, ',', '.');
        $fecha = \Carbon\Carbon::parse($turno->fecha)->format('d/m/Y');
        $hora = substr((string) $turno->hora_inicio, 0, 5);
        $cancha = $turno->cancha?->nombre ?? 'la cancha';
        $mensaje = "¡Hola *{$nombre}*! 👋\n\n✅ Confirmamos tu transferencia de *\${$monto}* para el turno del *{$fecha}* a las *{$hora} hs* en *{$cancha}* (*{$complejo->nombre}*).\n\n¡Tu reserva ya está asegurada! 🎾⚽";

        if ($telefono) {
            try {
                app(WhatsAppEvolutionService::class)->enviarMensajeTexto($telefono, $mensaje);
            } catch (\Throwable $e) {
                Log::warning('Error enviando WhatsApp de aprobación de transferencia: ' . $e->getMessage());
            }
        } else {
            $email = trim((string) ($turno->cliente_email ?? $turno->cliente?->email ?? ''));
            if ($email !== '') {
                try {
                    Mail::raw(str_replace('*', '', $mensaje), function ($mail) use ($email, $complejo) {
                        $mail->to($email)->subject("Transferencia Aprobada - {$complejo->nombre}");
                    });
                } catch (\Throwable $e) {
                    Log::warning('Error enviando Email de aprobación de transferencia: ' . $e->getMessage());
                }
            }
        }

        return response()->json(['message' => 'Transferencia aprobada y turno confirmado.']);
    }

    public function rechazarTransferencia(Request $request, string $subdomain, int $turnoId): JsonResponse
    {
        $complejo = $this->resolveAndAuthorize($request, $subdomain);
        if (!$complejo) {
            return response()->json(['message' => 'No autorizado o complejo no encontrado.'], 403);
        }

        $validated = $request->validate([
            'monto_aprobado' => 'nullable|numeric|min:0',
        ]);

        $turno = DB::transaction(function () use ($complejo, $turnoId, $validated) {
            $t = Turno::with(['cancha', 'cliente'])
                ->where('complejo_id', $complejo->id)
                ->where('id', $turnoId)
                ->lockForUpdate()
                ->firstOrFail();

            $t->estado = 'disponible';
            $t->estado_pago = 'pendiente';
            $t->monto_pagado = 0;
            $t->save();

            return $t;
        });

        $telefono = $turno->cliente_telefono ?: $turno->cliente?->telefono;
        if ($telefono) {
            try {
                $tel = preg_replace('/\D+/', '', (string) $telefono);
                if (strlen($tel) === 10) {
                    $tel = '549' . $tel;
                }
                $nombre = $turno->cliente_nombre ?: ($turno->cliente?->name ?? 'Jugador');
                $fecha = \Carbon\Carbon::parse($turno->fecha)->format('d/m/Y');
                $hora = substr((string) $turno->hora_inicio, 0, 5);

                app(WhatsAppEvolutionService::class)->enviarMensajeTexto(
                    $tel,
                    "Hola *{$nombre}*, no pudimos verificar tu transferencia para el turno del *{$fecha}* a las *{$hora} hs* en *{$complejo->nombre}*, por lo que la reserva fue liberada. Si creés que es un error, por favor comunicate con el club."
                );
            } catch (\Throwable $e) {
                Log::warning('Error enviando WhatsApp de rechazo de transferencia: ' . $e->getMessage());
            }
        }

        return response()->json(['message' => 'Transferencia rechazada y turno liberado.']);
    }

    public function webhookClub(Request $request, string $uuid): JsonResponse
    {
        $complejo = Complejo::where('uuid', $uuid)->first();
        if (!$complejo) {
            return response()->json(['status' => 'ignored'], 404);
        }

        $type = $request->input('type') ?? $request->input('topic');
        $paymentId = $request->input('data.id') ?? $request->input('id');

        if ($type === 'payment' && $paymentId) {
            $this->mpClubService->procesarWebhookClub($complejo, (string) $paymentId);
        }

        return response()->json(['status' => 'ok']);
    }
}
