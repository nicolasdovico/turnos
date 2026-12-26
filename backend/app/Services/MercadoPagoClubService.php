<?php

namespace App\Services;

use App\Models\Complejo;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;

class MercadoPagoClubService
{
    public function generarAuthUrl(Complejo $complejo): string
    {
        $clientId = config('services.mercadopago.client_id', env('MP_CLIENT_ID', ''));
        if (empty($clientId)) {
            throw new \RuntimeException('Falta configurar MP_CLIENT_ID de la plataforma en el servidor.');
        }
        $redirectUri = config('services.mercadopago.oauth_redirect_uri', env('MP_OAUTH_REDIRECT_URI', url('/api/webhooks/mercadopago/oauth/callback')));

        $nonce = Str::random(32);
        $statePayload = base64_encode(json_encode([
            'complejo_id' => $complejo->id,
            'subdominio' => $complejo->subdominio,
            'nonce' => $nonce,
        ]));

        Redis::setex("mp_oauth_state:{$nonce}", 900, (string) $complejo->id);

        $query = http_build_query([
            'client_id' => $clientId,
            'response_type' => 'code',
            'platform_id' => 'mp',
            'state' => $statePayload,
            'redirect_uri' => $redirectUri,
        ]);

        return "https://auth.mercadopago.com/authorization?{$query}";
    }

    public function procesarOAuthCallback(string $code, string $state): ?Complejo
    {
        $decoded = json_decode(base64_decode($state), true);
        if (!is_array($decoded) || empty($decoded['nonce']) || empty($decoded['complejo_id'])) {
            return null;
        }

        $redisKey = "mp_oauth_state:{$decoded['nonce']}";
        $storedComplejoId = Redis::get($redisKey);
        if (!$storedComplejoId || (int) $storedComplejoId !== (int) $decoded['complejo_id']) {
            return null;
        }
        Redis::del($redisKey);

        $complejo = Complejo::find($storedComplejoId);
        if (!$complejo) {
            return null;
        }

        $clientId = config('services.mercadopago.client_id', env('MP_CLIENT_ID', ''));
        $clientSecret = config('services.mercadopago.client_secret', env('MP_CLIENT_SECRET', ''));
        $redirectUri = config('services.mercadopago.oauth_redirect_uri', env('MP_OAUTH_REDIRECT_URI', url('/api/webhooks/mercadopago/oauth/callback')));

        $response = Http::asForm()->post('https://api.mercadopago.com/oauth/token', [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $redirectUri,
        ]);

        if (!$response->successful()) {
            Log::warning('Error intercambiando code OAuth de Mercado Pago: ' . $response->body());
            return null;
        }

        $data = $response->json();
        if (empty($data['access_token'])) {
            return null;
        }

        $complejo->mp_access_token = Crypt::encryptString($data['access_token']);
        if (!empty($data['refresh_token'])) {
            $complejo->mp_refresh_token = Crypt::encryptString($data['refresh_token']);
        }
        $complejo->mp_user_id = isset($data['user_id']) ? (string) $data['user_id'] : null;
        $complejo->mp_token_expires_at = now()->addSeconds((int) ($data['expires_in'] ?? 15552000));
        $complejo->mp_activo = true;
        $complejo->save();

        return $complejo;
    }

    public function obtenerAccessTokenValido(Complejo $complejo): ?string
    {
        if (!$complejo->mp_activo || empty($complejo->mp_access_token)) {
            return null;
        }

        // Si falta menos de 7 días para vencer y tenemos refresh_token, renovarlo automáticamente
        if (
            $complejo->mp_token_expires_at &&
            $complejo->mp_token_expires_at->lessThanOrEqualTo(now()->addDays(7)) &&
            !empty($complejo->mp_refresh_token)
        ) {
            $refreshed = $this->refrescarToken($complejo);
            if ($refreshed) {
                return $refreshed;
            }
        }

        try {
            return Crypt::decryptString($complejo->mp_access_token);
        } catch (\Throwable $e) {
            Log::error('No se pudo desencriptar mp_access_token del complejo ' . $complejo->id);
            return null;
        }
    }

    public function refrescarToken(Complejo $complejo): ?string
    {
        try {
            $refreshToken = Crypt::decryptString($complejo->mp_refresh_token);
        } catch (\Throwable $e) {
            return null;
        }

        $clientId = config('services.mercadopago.client_id', env('MP_CLIENT_ID', ''));
        $clientSecret = config('services.mercadopago.client_secret', env('MP_CLIENT_SECRET', ''));

        $response = Http::asForm()->post('https://api.mercadopago.com/oauth/token', [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'grant_type' => 'refresh_token',
            'refresh_token' => $refreshToken,
        ]);

        if (!$response->successful()) {
            Log::warning('Error refrescando token MP para complejo ' . $complejo->id . ': ' . $response->body());
            return null;
        }

        $data = $response->json();
        if (empty($data['access_token'])) {
            return null;
        }

        $complejo->mp_access_token = Crypt::encryptString($data['access_token']);
        if (!empty($data['refresh_token'])) {
            $complejo->mp_refresh_token = Crypt::encryptString($data['refresh_token']);
        }
        $complejo->mp_token_expires_at = now()->addSeconds((int) ($data['expires_in'] ?? 15552000));
        $complejo->save();

        return $data['access_token'];
    }

    public function crearPreferenciaTurno(Complejo $complejo, \App\Models\Turno $turno, float $montoACobrar, string $backUrlBase): ?string
    {
        $accessToken = $this->obtenerAccessTokenValido($complejo);
        if (!$accessToken) {
            return null;
        }

        $notificationUrl = url("/api/webhooks/mercadopago/club/{$complejo->uuid}");
        $canchaNombre = $turno->cancha?->nombre ?? 'Cancha';
        $fecha = \Carbon\Carbon::parse($turno->fecha)->format('d-m-Y');
        $hora = substr((string) $turno->hora_inicio, 0, 5);

        $response = Http::withToken($accessToken)
            ->post('https://api.mercadopago.com/checkout/preferences', [
                'items' => [
                    [
                        'title' => "Reserva {$canchaNombre} - {$fecha} {$hora} hs ({$complejo->nombre})",
                        'quantity' => 1,
                        'currency_id' => 'ARS',
                        'unit_price' => round($montoACobrar, 2),
                    ],
                ],
                'external_reference' => "turno:{$turno->id}:complejo:{$complejo->id}",
                'notification_url' => $notificationUrl,
                'back_urls' => [
                    'success' => "{$backUrlBase}/?mp_pago=success&turno_id={$turno->id}",
                    'failure' => "{$backUrlBase}/?mp_pago=failure&turno_id={$turno->id}",
                    'pending' => "{$backUrlBase}/?mp_pago=pending&turno_id={$turno->id}",
                ],
                'auto_return' => 'approved',
            ]);

        if (!$response->successful()) {
            Log::warning("Error creando preferencia MP para club {$complejo->id}: " . $response->body());
            return null;
        }

        return $response->json('init_point');
    }

    public function crearPreferenciaTorneo(Complejo $complejo, \App\Models\EquipoTorneo $equipo, \App\Models\Torneo $torneo, float $montoACobrar, string $backUrlBase): ?string
    {
        $accessToken = $this->obtenerAccessTokenValido($complejo);
        if (!$accessToken) {
            return null;
        }

        $notificationUrl = url("/api/webhooks/mercadopago/club/{$complejo->uuid}");

        $response = Http::withToken($accessToken)
            ->post('https://api.mercadopago.com/checkout/preferences', [
                'items' => [
                    [
                        'title' => "Inscripción Torneo {$torneo->nombre} - {$equipo->nombre} ({$complejo->nombre})",
                        'quantity' => 1,
                        'currency_id' => 'ARS',
                        'unit_price' => round($montoACobrar, 2),
                    ],
                ],
                'external_reference' => "torneo_equipo:{$equipo->id}:complejo:{$complejo->id}",
                'notification_url' => $notificationUrl,
                'back_urls' => [
                    'success' => "{$backUrlBase}/torneos/{$torneo->slug}?mp_pago=success&equipo_id={$equipo->id}",
                    'failure' => "{$backUrlBase}/torneos/{$torneo->slug}?mp_pago=failure&equipo_id={$equipo->id}",
                    'pending' => "{$backUrlBase}/torneos/{$torneo->slug}?mp_pago=pending&equipo_id={$equipo->id}",
                ],
                'auto_return' => 'approved',
            ]);

        if (!$response->successful()) {
            Log::warning("Error creando preferencia MP torneo para club {$complejo->id}: " . $response->body());
            return null;
        }

        return $response->json('init_point');
    }

    public function procesarWebhookClub(Complejo $complejo, string $paymentId): bool
    {
        $accessToken = $this->obtenerAccessTokenValido($complejo);
        if (!$accessToken) {
            return false;
        }

        $response = Http::withToken($accessToken)
            ->get("https://api.mercadopago.com/v1/payments/{$paymentId}");

        if (!$response->successful()) {
            Log::warning("Error consultando pago MP {$paymentId} para club {$complejo->id}");
            return false;
        }

        $payment = $response->json();
        if (($payment['status'] ?? '') !== 'approved') {
            return false;
        }

        $extRef = (string) ($payment['external_reference'] ?? '');
        $montoPagado = (float) ($payment['transaction_amount'] ?? 0);

        if (preg_match('/^torneo_equipo:(\d+):complejo:(\d+)$/', $extRef, $tMatches)) {
            $equipoId = (int) $tMatches[1];
            \Illuminate\Support\Facades\DB::transaction(function () use ($complejo, $equipoId, $montoPagado) {
                $equipo = \App\Models\EquipoTorneo::where('complejo_id', $complejo->id)
                    ->where('id', $equipoId)
                    ->lockForUpdate()
                    ->first();

                if (!$equipo) {
                    return;
                }

                $equipo->update([
                    'estado_pago' => 'pagado',
                    'monto_pagado' => $montoPagado > 0 ? $montoPagado : $equipo->monto_pagado,
                    'metodo_pago' => 'mercadopago',
                    'pagado_at' => now(),
                ]);

                if (!empty($equipo->contacto_telefono)) {
                    $tel = preg_replace('/\D+/', '', (string) $equipo->contacto_telefono);
                    if (strlen($tel) === 10) {
                        $tel = '549' . $tel;
                    }
                    $torneoNombre = $equipo->torneo?->nombre ?? 'Torneo';
                    $fechaInicio = $equipo->torneo?->fecha_inicio ? \Carbon\Carbon::parse($equipo->torneo->fecha_inicio)->format('d/m/Y') : null;
                    $fechaWa = $fechaInicio ? "\n📅 Fecha de inicio: *{$fechaInicio}*" : '';
                    $mensaje = "🏆 *¡INSCRIPCIÓN CONFIRMADA!* 🏆\n\n¡Hola *{$equipo->nombre}*! 🙌\n\nTu pago por Mercado Pago fue aprobado y ya tenés tu lugar asegurado en *{$torneoNombre}* de *{$complejo->nombre}*.{$fechaWa}\n\n🔥 ¡A prepararse para dejar todo en la cancha! Cualquier novedad sobre horarios y cruces te vamos a estar avisando por acá. ¡Nos vemos pronto!";
                    try {
                        app(\App\Services\WhatsAppEvolutionService::class)->enviarMensajeTexto($tel, $mensaje);
                    } catch (\Throwable $e) {
                        Log::warning("No se pudo enviar WhatsApp de confirmación MP torneo: " . $e->getMessage());
                    }
                }
                if (!empty($equipo->contacto_email)) {
                    $torneoNombre = $equipo->torneo?->nombre ?? 'Torneo';
                    $textoMail = "¡Hola {$equipo->nombre}!\n\n"
                        . "Tu pago por Mercado Pago fue aprobado y ya tenés tu lugar asegurado en {$torneoNombre} de {$complejo->nombre}.\n\n"
                        . "¡A prepararse para dejar todo en la cancha! Cualquier novedad sobre horarios y cruces te vamos a estar avisando.\n\n"
                        . "Saludos,\n{$complejo->nombre}";
                    try {
                        \Illuminate\Support\Facades\Mail::raw($textoMail, function ($message) use ($equipo, $torneoNombre, $complejo) {
                            $message->to($equipo->contacto_email)
                                ->subject("Inscripción confirmada: {$torneoNombre} - {$complejo->nombre}");
                        });
                    } catch (\Throwable $e) {
                        Log::warning("No se pudo enviar email de confirmación MP torneo: " . $e->getMessage());
                    }
                }
            });

            return true;
        }

        if (!preg_match('/^turno:(\d+):complejo:(\d+)$/', $extRef, $matches)) {
            return false;
        }

        $turnoId = (int) $matches[1];

        \Illuminate\Support\Facades\DB::transaction(function () use ($complejo, $turnoId, $montoPagado) {
            $turno = \App\Models\Turno::where('complejo_id', $complejo->id)
                ->where('id', $turnoId)
                ->lockForUpdate()
                ->first();

            if (!$turno) {
                return;
            }

            $turno->estado = 'reservado';
            $turno->monto_pagado = max((float) $turno->monto_pagado, $montoPagado);
            $turno->estado_pago = ((float) $turno->monto_pagado >= (float) $turno->precio) ? 'pagado' : 'senado';
            $turno->save();
        });

        return true;
    }
}
