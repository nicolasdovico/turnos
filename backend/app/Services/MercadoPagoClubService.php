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
}
