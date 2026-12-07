<?php

namespace App\Services;

use App\Models\Cancha;
use App\Models\Turno;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class WhatsAppEvolutionService
{
    protected string $baseUrl;
    protected string $apiKey;
    protected string $instance;

    public function __construct()
    {
        $this->baseUrl = rtrim(config('services.evolution_api.url', 'http://evolution_api:8080'), '/');
        $this->apiKey = config('services.evolution_api.api_key', 'evolution_secret_token_saas');
        $this->instance = config('services.evolution_api.instance', 'turnos');
    }

    /**
     * Enviar mensaje de WhatsApp avisando sobre un turno liberado.
     */
    public function enviarMensajeTurnoLiberado(
        User $user,
        Cancha $cancha,
        string $fecha,
        string $horaInicio,
        ?string $horaFin = null
    ): bool {
        if (empty($user->telefono)) {
            Log::warning("WhatsApp lista de espera no enviado: el usuario {$user->id} ({$user->name}) no tiene teléfono registrado.");
            return false;
        }

        $numeroLimpio = $this->formatearNumeroTelefono($user->telefono);
        if (empty($numeroLimpio)) {
            Log::warning("WhatsApp lista de espera no enviado: teléfono de usuario {$user->id} ({$user->telefono}) no pudo ser formateado.");
            return false;
        }

        $complejo = $cancha->complejo;
        $complejoNombre = $complejo?->nombre ?: 'Tu Club Deportivo';
        $subdominio = $complejo?->subdominio ?: 'app';
        $fechaCarbon = Carbon::parse($fecha);
        $fechaFormateada = $fechaCarbon->format('d/m/Y');
        $horaFinTexto = $horaFin ? " a {$horaFin}" : '';

        // Construir URL directa de reserva
        $frontendHost = env('FRONTEND_URL', 'http://localhost:8080');
        if ($subdominio && $subdominio !== 'app' && !str_contains($frontendHost, $subdominio)) {
            $parsed = parse_url($frontendHost);
            $host = $parsed['host'] ?? 'localhost';
            $port = isset($parsed['port']) ? ':' . $parsed['port'] : '';
            $scheme = $parsed['scheme'] ?? 'http';
            $reservaUrl = "{$scheme}://{$subdominio}.{$host}{$port}/?fecha={$fecha}&cancha={$cancha->id}";
        } else {
            $reservaUrl = "{$frontendHost}/?fecha={$fecha}&cancha={$cancha->id}";
        }

        $mensaje = "🎾 *¡Turno Liberado en {$complejoNombre}!* \n\n"
            . "Hola *{$user->name}*, se acaba de liberar el turno que estabas esperando:\n"
            . "🏟️ *Cancha:* {$cancha->nombre}\n"
            . "📅 *Fecha:* {$fechaFormateada}\n"
            . "⏰ *Horario:* {$horaInicio}{$horaFinTexto} hs\n\n"
            . "👉 *Reservalo ya mismo antes que nadie:*\n{$reservaUrl}\n\n"
            . "⚡ _Quien complete la reserva primero se queda con el turno._";

        return $this->enviarMensajeTexto($numeroLimpio, $mensaje);
    }

    /**
     * Enviar recordatorio de turno por WhatsApp al cliente.
     */
    public function enviarRecordatorioTurno(Turno $turno): bool
    {
        $turno->loadMissing(['cliente', 'cancha', 'complejo']);

        $telefono = $turno->cliente_telefono ?: $turno->cliente?->telefono;
        $nombre = $turno->cliente_nombre ?: $turno->cliente?->name ?: 'Estimado/a cliente';

        if (empty($telefono)) {
            Log::warning("WhatsApp recordatorio no enviado: el turno {$turno->id} no tiene teléfono registrado.");
            return false;
        }

        $numeroLimpio = $this->formatearNumeroTelefono($telefono);
        if (empty($numeroLimpio)) {
            Log::warning("WhatsApp recordatorio no enviado: teléfono de turno {$turno->id} ({$telefono}) no pudo ser formateado.");
            return false;
        }

        $complejo = $turno->complejo ?: $turno->cancha?->complejo;
        $complejoNombre = $complejo?->nombre ?: 'Tu Club Deportivo';
        $canchaNombre = $turno->cancha?->nombre ?: 'Cancha';
        $deporte = ucfirst($turno->cancha?->deporte ?: 'Deporte');
        $subdominio = $complejo?->subdominio ?: 'app';

        $fechaCarbon = Carbon::parse($turno->fecha);
        $fechaFormateada = $fechaCarbon->format('d/m/Y');
        $horaInicio = substr($turno->hora_inicio, 0, 5);
        $horaFin = $turno->hora_fin ? substr($turno->hora_fin, 0, 5) : '';
        $horarioTexto = $horaFin ? "{$horaInicio} a {$horaFin}" : $horaInicio;

        // Estado financiero / Saldo
        $saldoPendiente = (float) ($turno->saldo_pendiente ?? 0);
        $infoPago = "";
        if ($saldoPendiente > 0) {
            $infoPago = "💰 *Saldo a abonar en el club:* $" . number_format($saldoPendiente, 2, ',', '.') . "\n";
        } elseif ($turno->monto_pagado > 0 && $saldoPendiente <= 0) {
            $infoPago = "✅ *Estado del Pago:* 100% Abonado\n";
        }

        // Ubicación / Dirección y enlace GPS si existen
        $direccionTexto = "";
        if (!empty($complejo?->direccion)) {
            $direccionTexto = "📍 *Ubicación:* {$complejo->direccion}\n";
        }
        if (!empty($complejo?->latitud) && !empty($complejo?->longitud)) {
            $direccionTexto .= "🗺️ *Cómo llegar:* https://www.google.com/maps/dir/?api=1&destination={$complejo->latitud},{$complejo->longitud}\n";
        }

        // Construir URL del club
        $frontendHost = env('FRONTEND_URL', 'http://localhost:8080');
        if ($subdominio && $subdominio !== 'app' && !str_contains($frontendHost, $subdominio)) {
            $parsed = parse_url($frontendHost);
            $host = $parsed['host'] ?? 'localhost';
            $port = isset($parsed['port']) ? ':' . $parsed['port'] : '';
            $scheme = $parsed['scheme'] ?? 'http';
            $clubUrl = "{$scheme}://{$subdominio}.{$host}{$port}/";
        } else {
            $clubUrl = "{$frontendHost}/";
        }

        $iconoDeporte = match (strtolower($turno->cancha?->deporte ?? '')) {
            'padel' => '🎾',
            'tenis' => '🎾',
            'futbol' => '⚽',
            'basquet' => '🏀',
            'squash' => '🏸',
            default => '🏆',
        };

        $mensaje = "⏰ *¡Recordatorio de Turno en {$complejoNombre}!* {$iconoDeporte}\n\n"
            . "Hola *{$nombre}*, te recordamos que tienes una reserva programada para hoy:\n\n"
            . "🏟️ *Cancha:* {$canchaNombre} ({$deporte})\n"
            . "📅 *Fecha:* {$fechaFormateada}\n"
            . "⏰ *Horario:* {$horarioTexto} hs\n"
            . $infoPago
            . $direccionTexto
            . "\n👉 *Sitio del Club:*\n{$clubUrl}\n\n"
            . "⚡ _¡Te esperamos para jugar! Recordá asistir con ropa deportiva y calzado adecuado._";

        $enviado = $this->enviarMensajeTexto($numeroLimpio, $mensaje, false);

        // Si el complejo tiene coordenadas GPS, enviar la ubicación interactiva nativa de WhatsApp
        if ($enviado) {
            $lat = $complejo?->latitud;
            $lng = $complejo?->longitud;

            if (!empty($lat) && !empty($lng)) {
                // Pausa breve de 1 segundo para evitar colisiones en el socket de WhatsApp/Baileys
                sleep(1);

                $this->enviarUbicacion(
                    $numeroLimpio,
                    (float) $lat,
                    (float) $lng,
                    $complejoNombre,
                    $complejo->direccion ?: 'Ubicación del Club'
                );
            } else {
                Log::info("WhatsApp recordatorio: El complejo ID {$complejo?->id} no posee latitud/longitud configuradas para enviar ubicación.");
            }
        }

        return $enviado;
    }

    /**
     * Enviar notificación de cancelación por lluvia / mal clima al cliente.
     */
    public function enviarCancelacionLluvia(
        Turno $turno,
        string $tipoReembolso = 'billetera',
        ?float $montoReembolsado = null,
        ?string $linkVale = null,
        ?string $codigoVale = null
    ): bool {
        $turno->loadMissing(['cliente', 'cancha', 'complejo']);

        $telefono = $turno->cliente_telefono ?: $turno->cliente?->telefono;
        $nombre = $turno->cliente_nombre ?: $turno->cliente?->name ?: 'Estimado/a cliente';

        if (empty($telefono)) {
            Log::warning("WhatsApp cancelación lluvia no enviado: turno {$turno->id} no tiene teléfono asignado.");
            return false;
        }

        $numeroLimpio = $this->formatearNumeroTelefono($telefono);
        if (empty($numeroLimpio)) {
            Log::warning("WhatsApp cancelación lluvia no enviado: teléfono de turno {$turno->id} ({$telefono}) no es válido.");
            return false;
        }

        $complejo = $turno->complejo ?: $turno->cancha?->complejo;
        $complejoNombre = $complejo?->nombre ?: 'Tu Club Deportivo';
        $canchaNombre = $turno->cancha?->nombre ?: 'Cancha';
        $fechaCarbon = Carbon::parse($turno->fecha);
        $fechaFormateada = $fechaCarbon->format('d/m/Y');
        $horaInicio = substr($turno->hora_inicio, 0, 5);
        $horaFin = $turno->hora_fin ? substr($turno->hora_fin, 0, 5) : '';
        $horarioTexto = $horaFin ? "{$horaInicio} a {$horaFin}" : $horaInicio;
        $montoEfectivo = $montoReembolsado ?? (float) $turno->monto_pagado;
        $montoFormat = number_format($montoEfectivo, 2, ',', '.');

        if ($tipoReembolso === 'vale' && $linkVale) {
            $detalleCredito = "🎟️ *Tu dinero está 100% protegido:*\n"
                . "Hemos emitido a tu nombre un *Vale Digital de Crédito* por *$" . $montoFormat . "* (Código: *{$codigoVale}*).\n\n"
                . "👉 Accedé a tu vale en el siguiente enlace para utilizarlo online o dictarlo en recepción:\n"
                . "{$linkVale}\n\n"
                . "_(Válido para tu próxima reserva sin perder tu seña)_";
        } elseif ($tipoReembolso === 'billetera' && $montoEfectivo > 0) {
            $detalleCredito = "💰 *Reembolso automático:* Hemos acreditado *$" . $montoFormat . "* a tu Billetera Virtual del club para que reserves cuando desees sin perder tu dinero.";
        } else {
            $detalleCredito = "ℹ️ Tu turno ha quedado cancelado por contingencia climática. ¡Te esperamos pronto en las canchas!";
        }

        $mensaje = "🌧️ *Aviso de Suspensión por Lluvia - {$complejoNombre}*\n\n"
            . "Hola *{$nombre}*, lamentamos informarte que debido a las condiciones climáticas (lluvia / tormenta), tu turno de hoy *{$fechaFormateada}* a las *{$horarioTexto} hs* en *{$canchaNombre}* debió ser suspendido por seguridad deportiva.\n\n"
            . "{$detalleCredito}\n\n"
            . "¡Muchas gracias por tu comprensión!";

        return $this->enviarMensajeTexto($numeroLimpio, $mensaje);
    }

    /**
     * Envía mensaje de texto plano a través de Evolution API.
     */
    public function enviarMensajeTexto(string $numero, string $texto, bool $linkPreview = false): bool
    {
        try {
            $numero = $this->normalizarNumeroWhatsApp($numero);
            if ($numero === '') {
                return false;
            }

            $endpoint = "{$this->baseUrl}/message/sendText/{$this->instance}";

            $response = Http::timeout(15)
                ->withHeaders([
                    'apikey' => $this->apiKey,
                    'Content-Type' => 'application/json',
                ])
                ->post($endpoint, [
                    'number' => $numero,
                    'text' => $texto,
                    'linkPreview' => $linkPreview,
                ]);

            if ($response->successful()) {
                Log::info("WhatsApp enviado exitosamente vía Evolution API a {$numero}");
                return true;
            }

            Log::warning("Evolution API response error ({$response->status()}): " . $response->body());
            return false;
        } catch (\Throwable $e) {
            Log::warning("No se pudo conectar con Evolution API ({$this->baseUrl}): " . $e->getMessage());
            return false;
        }
    }

    /**
     * Normaliza números argentinos para Evolution API (formato 549 + 10 dígitos).
     */
    protected function normalizarNumeroWhatsApp(string $numero): string
    {
        $soloDigitos = preg_replace('/\D+/', '', $numero) ?? '';
        if ($soloDigitos === '') {
            return '';
        }

        // Quitar 0 inicial si lo ingresaron con prefijo nacional (ej: 011...)
        if (str_starts_with($soloDigitos, '0') && strlen($soloDigitos) >= 11) {
            $soloDigitos = substr($soloDigitos, 1);
        }

        // 10 dígitos locales (ej: 1155551234) -> 5491155551234
        if (strlen($soloDigitos) === 10) {
            return '549' . $soloDigitos;
        }

        // 12 dígitos empezando con 54 sin el 9 (ej: 541155551234) -> 5491155551234
        if (strlen($soloDigitos) === 12 && str_starts_with($soloDigitos, '54') && !str_starts_with($soloDigitos, '549')) {
            return '549' . substr($soloDigitos, 2);
        }

        return $soloDigitos;
    }

    /**
     * Envía tarjeta de ubicación nativa interactiva de WhatsApp (Google Maps / Waze).
     */
    public function enviarUbicacion(
        string $numero,
        float $latitud,
        float $longitud,
        ?string $nombre = null,
        ?string $direccion = null
    ): bool {
        try {
            $endpoint = "{$this->baseUrl}/message/sendLocation/{$this->instance}";

            // Payload híbrido: compatible con Evolution API v1 y v2
            $payload = [
                'number' => $numero,
                'latitude' => (float) $latitud,
                'longitude' => (float) $longitud,
                'name' => $nombre ?: 'Ubicación',
                'address' => $direccion ?: 'Dirección',
                'locationMessage' => [
                    'latitude' => (float) $latitud,
                    'longitude' => (float) $longitud,
                    'name' => $nombre ?: 'Ubicación',
                    'address' => $direccion ?: 'Dirección',
                ],
                'options' => [
                    'delay' => 1200,
                    'presence' => 'composing',
                ],
            ];

            $response = Http::timeout(15)
                ->withHeaders([
                    'apikey' => $this->apiKey,
                    'Content-Type' => 'application/json',
                ])
                ->post($endpoint, $payload);

            if ($response->successful()) {
                Log::info("Ubicación WhatsApp enviada exitosamente vía Evolution API a {$numero} ({$latitud}, {$longitud})");
                return true;
            }

            Log::warning("Evolution API sendLocation error ({$response->status()}): " . $response->body());
            return false;
        } catch (\Throwable $e) {
            Log::warning("No se pudo enviar ubicación vía Evolution API ({$this->baseUrl}): " . $e->getMessage());
            return false;
        }
    }

    /**
     * Limpia y estandariza el número de teléfono con código de país.
     */
    protected function formatearNumeroTelefono(string $telefono): string
    {
        $digitos = preg_replace('/\D+/', '', $telefono);

        if (empty($digitos)) {
            return '';
        }

        // Si empieza con 0 en Argentina, quitar el 0 inicial (ej. 011... -> 11...)
        if (str_starts_with($digitos, '0')) {
            $digitos = substr($digitos, 1);
        }

        // Si contiene el prefijo móvil local '15' después del código de área de Buenos Aires (ej. 11 15 4455-6677 -> 1144556677)
        if (strlen($digitos) === 12 && str_starts_with($digitos, '1115')) {
            $digitos = '11' . substr($digitos, 4);
        }

        // Si tiene 10 dígitos y empieza con '15' sin código de área (ej. 15 4455-6677), asumir CABA/AMBA (11)
        if (strlen($digitos) === 10 && str_starts_with($digitos, '15')) {
            $digitos = '11' . substr($digitos, 2);
        }

        // Si contiene prefijo de área de 3 dígitos (ej. 341, 351, 221, 223) seguido de '15' (12 dígitos)
        if (strlen($digitos) === 12 && (str_starts_with($digitos, '2') || str_starts_with($digitos, '3')) && substr($digitos, 3, 2) === '15') {
            $digitos = substr($digitos, 0, 3) . substr($digitos, 5);
        }

        // Si es número argentino de 10 dígitos (ej. 1133445566, 3414567890), agregar 549
        if (strlen($digitos) === 10 && (str_starts_with($digitos, '11') || str_starts_with($digitos, '2') || str_starts_with($digitos, '3'))) {
            $digitos = '549' . $digitos;
        }

        // Si tiene 11 dígitos y empieza con 9 (ej. 91133445566), agregar 54
        if (strlen($digitos) === 11 && str_starts_with($digitos, '9')) {
            $digitos = '54' . $digitos;
        }

        // Si tiene 12 dígitos y empieza con 54 pero no 549 (ej. 541133445566), insertar el 9: 5491133445566
        if (strlen($digitos) === 12 && str_starts_with($digitos, '54') && !str_starts_with($digitos, '549')) {
            $digitos = '549' . substr($digitos, 2);
        }

        return $digitos;
    }
}
