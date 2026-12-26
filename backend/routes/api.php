<?php

use App\Http\Controllers\Api\DisponibilidadController;
use App\Http\Controllers\Api\HealthCheckController;
use App\Http\Controllers\Api\TurnoBloqueoController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'name' => 'SaaS Deportivo & Turnos API',
        'version' => '1.0.0',
        'status' => 'online',
        'endpoints' => [
            'health' => '/api/health',
            'disponibilidad' => '/api/canchas/{id}/disponibilidad',
            'bloqueo_temporal' => '/api/turnos/bloquear-temporal',
            'confirmar_reserva' => '/api/turnos/confirmar',
            'turnos_fijos' => '/api/turnos/fijos',
            'split_payment' => '/api/turnos/{id}/split',
            'partidos_abiertos' => '/api/partidos-abiertos',
            'torneos' => '/api/torneos',
            'pos_productos' => '/api/pos/productos',
            'caja_resumen' => '/api/caja/resumen-diario',
            'cms_paginas' => '/api/cms/paginas',
        ],
    ]);
});

Route::get('/health', HealthCheckController::class);

Route::get('/vincular-whatsapp', function () {
    $apiUrl = rtrim(config('services.evolution_api.url', 'http://evolution_api:8080'), '/');
    $apiKey = config('services.evolution_api.api_key', 'evolution_secret_token_saas');
    $instance = config('services.evolution_api.instance', 'turnos');

    try {
        // 1. Verificar si la instancia existe y su estado
        $stateRes = \Illuminate\Support\Facades\Http::timeout(15)
            ->withHeaders(['apikey' => $apiKey])
            ->get("{$apiUrl}/instance/connectionState/{$instance}");
        
        $stateJson = $stateRes->json();
        $state = $stateJson['instance']['state'] ?? null;

        if ($state === 'open') {
            return response('<html><head><meta charset="utf-8"><title>WhatsApp Conectado</title><style>body{background:#022c22;color:#34d399;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;}</style></head><body><h1>✅ ¡WhatsApp Conectado Exitosamente!</h1><p style="color:#a7f3d0;font-size:16px;">La instancia turnos ya está activa y lista para enviar recordatorios.</p></body></html>', 200)
                ->header('Content-Type', 'text/html');
        }

        // 2. Si no existe o no tiene estado, intentamos crearla
        if ($stateRes->status() === 404 || !$state) {
            $createRes = \Illuminate\Support\Facades\Http::timeout(25)
                ->withHeaders(['apikey' => $apiKey])
                ->post("{$apiUrl}/instance/create", [
                    'instanceName' => $instance,
                    'token' => 'turnos_token',
                    'qrcode' => true,
                    'integration' => 'WHATSAPP-BAILEYS',
                ]);
            
            $createJson = $createRes->json();
            $qrBase64 = $createJson['qrcode']['base64'] ?? null;
            if ($qrBase64) {
                $html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Vincular WhatsApp</title><meta http-equiv="refresh" content="8"><style>body{background:#0f172a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;}img{background:#fff;padding:16px;border-radius:16px;box-shadow:0 10px 25px rgba(0,0,0,0.5);width:300px;height:300px;}h2{margin-bottom:6px;}p{color:#94a3b8;font-size:14px;margin-bottom:20px;}</style></head><body><h2>Escanear con WhatsApp Business</h2><p>Abre WhatsApp Business > Dispositivos vinculados > Vincular un dispositivo</p><img src="' . $qrBase64 . '" alt="QR WhatsApp"><p style="font-size:12px;margin-top:16px;">🔄 Esta pantalla se actualiza automáticamente cada 8 segundos</p></body></html>';
                return response($html, 200)->header('Content-Type', 'text/html');
            }
        }

        // 3. Obtener el QR de conexión
        $res = \Illuminate\Support\Facades\Http::timeout(15)
            ->withHeaders(['apikey' => $apiKey])
            ->get("{$apiUrl}/instance/connect/{$instance}");
        
        $json = $res->json();
        $qrBase64 = $json['base64'] ?? null;

        if (!$qrBase64) {
            return response('<html><head><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>Generando QR...</title><style>body{background:#0f172a;color:#fff;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;}</style></head><body><h2>Iniciando instancia y generando QR...</h2><p style="color:#94a3b8;">Aguarde un momento (se actualiza automáticamente cada 3s)</p></body></html>', 200)
                ->header('Content-Type', 'text/html');
        }

        $html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Vincular WhatsApp</title><meta http-equiv="refresh" content="8"><style>body{background:#0f172a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;}img{background:#fff;padding:16px;border-radius:16px;box-shadow:0 10px 25px rgba(0,0,0,0.5);width:300px;height:300px;}h2{margin-bottom:6px;}p{color:#94a3b8;font-size:14px;margin-bottom:20px;}</style></head><body><h2>Escanear con WhatsApp Business</h2><p>Abre WhatsApp Business > Dispositivos vinculados > Vincular un dispositivo</p><img src="' . $qrBase64 . '" alt="QR WhatsApp"><p style="font-size:12px;margin-top:16px;">🔄 Esta pantalla se actualiza automáticamente cada 8 segundos</p></body></html>';

        return response($html, 200)->header('Content-Type', 'text/html');
    } catch (\Throwable $e) {
        return response('<html><head><meta charset="utf-8"><title>Error Conexión</title><style>body{background:#450a0a;color:#fca5a5;font-family:sans-serif;padding:40px;}</style></head><body><h2>Error al comunicarse con Evolution API</h2><p><b>URL configurada:</b> ' . htmlspecialchars($apiUrl) . '</p><p><b>Detalle:</b> ' . htmlspecialchars($e->getMessage()) . '</p><p style="color:#fecaca;">Verifica en Railway que la variable EVOLUTION_API_URL esté bien escrita en el servicio backend y que el servicio evolution-api esté online.</p></body></html>', 500)
            ->header('Content-Type', 'text/html');
    }
});

Route::get('/canchas/{id}/disponibilidad', DisponibilidadController::class)
    ->middleware('tenant.has_module:reservas');

Route::post('/turnos/bloquear-temporal', TurnoBloqueoController::class)
    ->middleware('tenant.has_module:reservas');

Route::post('/turnos/liberar-bloqueo', [TurnoBloqueoController::class, 'liberarBloqueo'])
    ->middleware('tenant.has_module:reservas');

Route::post('/turnos/confirmar', \App\Http\Controllers\Api\TurnoConfirmarController::class)
    ->middleware('tenant.has_module:reservas');

Route::get('/turnos/mis-turnos', [\App\Http\Controllers\Api\TurnoCancelacionController::class, 'misTurnos']);
Route::post('/turnos/{id}/cancelar-cliente', [\App\Http\Controllers\Api\TurnoCancelacionController::class, 'cancelarCliente']);

Route::get('/wallet/saldo', [\App\Http\Controllers\Api\WalletController::class, 'getSaldo']);
Route::get('/wallet/movimientos', [\App\Http\Controllers\Api\WalletController::class, 'getMovimientos']);

Route::post('/lista-espera', [\App\Http\Controllers\Api\ListaEsperaController::class, 'suscribir']);
Route::post('/canchas/{id}/lista-espera', [\App\Http\Controllers\Api\ListaEsperaController::class, 'suscribir']);
Route::delete('/lista-espera', [\App\Http\Controllers\Api\ListaEsperaController::class, 'desuscribir']);
Route::delete('/canchas/{id}/lista-espera', [\App\Http\Controllers\Api\ListaEsperaController::class, 'desuscribir']);
Route::get('/lista-espera/mis-suscripciones', [\App\Http\Controllers\Api\ListaEsperaController::class, 'misSuscripciones']);

Route::post('/turnos/fijos', \App\Http\Controllers\Api\TurnoFijoController::class)
    ->middleware(['tenant.has_module:reservas', 'tenant.has_module:turnos_fijos']);

Route::middleware('tenant.has_module:pos_buffet')->group(function () {
    Route::get('/pos/productos', [\App\Http\Controllers\Api\POSController::class, 'indexProductos']);
    Route::get('/pos/turnos-activos', [\App\Http\Controllers\Api\POSController::class, 'turnosActivos']);
    Route::post('/pos/productos', [\App\Http\Controllers\Api\POSController::class, 'storeProducto']);
    Route::put('/pos/productos/{id}', [\App\Http\Controllers\Api\POSController::class, 'updateProducto']);
    Route::delete('/pos/productos/{id}', [\App\Http\Controllers\Api\POSController::class, 'destroyProducto']);
    Route::post('/pos/ventas', [\App\Http\Controllers\Api\POSController::class, 'storeVenta']);
    Route::post('/turnos/{id}/consumos', [\App\Http\Controllers\Api\POSController::class, 'storeConsumoTurno']);
});

Route::post('/caja/apertura', [\App\Http\Controllers\Api\CajaController::class, 'apertura']);
Route::post('/caja/cierre', [\App\Http\Controllers\Api\CajaController::class, 'cierre']);
Route::get('/caja/resumen-diario', [\App\Http\Controllers\Api\CajaController::class, 'resumenDiario']);

Route::middleware('tenant.has_module:cms_web')->group(function () {
    Route::get('/cms/paginas', [\App\Http\Controllers\Api\PaginaController::class, 'index']);
    Route::get('/cms/paginas/{slug}', [\App\Http\Controllers\Api\PaginaController::class, 'show']);
    Route::post('/cms/paginas', [\App\Http\Controllers\Api\PaginaController::class, 'store']);
    Route::put('/cms/paginas/{id}', [\App\Http\Controllers\Api\PaginaController::class, 'update']);
    Route::delete('/cms/paginas/{id}', [\App\Http\Controllers\Api\PaginaController::class, 'destroy']);
});

Route::post('/tenants/revalidate', [\App\Http\Controllers\Api\PaginaController::class, 'triggerRevalidate']);

// Checkout público de cuotas de Split Payment (no requiere header de tenant ya que el token_pago identifica unívocamente la cuota y su complejo)
Route::post('/split-pagos/{token}/pagar', [\App\Http\Controllers\Api\SplitPaymentController::class, 'pagarCuota']);
Route::post('/split-pagos/{token}/rechazar', [\App\Http\Controllers\Api\SplitPaymentController::class, 'rechazarCuota']);
Route::get('/split-pagos/{token}', [\App\Http\Controllers\Api\SplitPaymentController::class, 'showCuota']);

Route::middleware('tenant.has_module:split_payment')->group(function () {
    Route::post('/turnos/{id}/split', [\App\Http\Controllers\Api\SplitPaymentController::class, 'splitTurno']);
    Route::post('/partidos-abiertos/crear', [\App\Http\Controllers\Api\SplitPaymentController::class, 'crearPartidoDirecto']);
    Route::get('/partidos-abiertos', [\App\Http\Controllers\Api\SplitPaymentController::class, 'indexPartidos']);
    Route::post('/partidos-abiertos/{id}/unirse', [\App\Http\Controllers\Api\SplitPaymentController::class, 'unirsePartido']);
    Route::post('/partidos-abiertos/{id}/cancelar', [\App\Http\Controllers\Api\SplitPaymentController::class, 'cancelarPartido']);
    Route::get('/turnos-para-split', [\App\Http\Controllers\Api\SplitPaymentController::class, 'turnosParaSplit']);
});

Route::middleware('tenant.has_module:torneos')->group(function () {
    Route::get('/torneos/deportes-disponibles', [\App\Http\Controllers\Api\TorneoController::class, 'deportesDisponibles']);
    Route::get('/torneos', [\App\Http\Controllers\Api\TorneoController::class, 'index']);
    Route::post('/torneos', [\App\Http\Controllers\Api\TorneoController::class, 'store']);
    Route::get('/torneos/{id}', [\App\Http\Controllers\Api\TorneoController::class, 'show']);
    Route::put('/torneos/{id}', [\App\Http\Controllers\Api\TorneoController::class, 'update']);
    Route::post('/torneos/{id}/equipos', [\App\Http\Controllers\Api\TorneoController::class, 'inscribirEquipo']);
    Route::post('/torneos/{id}/inscribirse-online', [\App\Http\Controllers\Api\TorneoController::class, 'inscribirseOnline']);
    Route::post('/torneos/equipos/{equipoId}/pago', [\App\Http\Controllers\Api\TorneoController::class, 'registrarPagoEquipo']);
    Route::post('/torneos/equipos/{equipoId}/comprobante', [\App\Http\Controllers\Api\TorneoController::class, 'subirComprobanteEquipo']);
    Route::post('/torneos/equipos/{equipoId}/aprobar-pago', [\App\Http\Controllers\Api\TorneoController::class, 'aprobarPagoEquipo']);
    Route::post('/torneos/equipos/{equipoId}/rechazar-pago', [\App\Http\Controllers\Api\TorneoController::class, 'rechazarPagoEquipo']);
    Route::get('/torneos/inscripcion/{token}', [\App\Http\Controllers\Api\TorneoController::class, 'obtenerInscripcionPorToken']);
    Route::post('/torneos/equipos/{equipoId}/baja', [\App\Http\Controllers\Api\TorneoController::class, 'darDeBajaEquipo']);
    Route::post('/torneos/{id}/generar-fixture', [\App\Http\Controllers\Api\TorneoController::class, 'generarFixture']);
    Route::get('/torneos/{id}/bracket', [\App\Http\Controllers\Api\TorneoController::class, 'getBracket']);
    Route::get('/torneos/{id}/tabla-posiciones', [\App\Http\Controllers\Api\TorneoController::class, 'getTablaPosiciones']);
    Route::post('/torneos/partidos/{partidoId}/programar', [\App\Http\Controllers\Api\TorneoController::class, 'programarPartido']);
    Route::post('/torneos/partidos/{partidoId}/resultado', [\App\Http\Controllers\Api\TorneoController::class, 'registrarResultado']);
});

Route::get('/planes', function () {
    return response()->json([
        'data' => \App\Models\Plan::with('modulos')->where('estado', 'activo')->orderBy('precio_mensual', 'asc')->get(),
    ]);
});

Route::get('/tipos-negocio', function () {
    return response()->json([
        'data' => \App\Models\TipoNegocio::where('esta_activo', true)->orderBy('id', 'asc')->get(),
    ]);
});

Route::get('/deportes', [\App\Http\Controllers\Api\DeporteController::class, 'index']);

Route::prefix('clubs')->group(function () {
    Route::get('/check-subdomain', [\App\Http\Controllers\Api\ClubOnboardingController::class, 'checkSubdomain']);
    Route::post('/registro', [\App\Http\Controllers\Api\ClubOnboardingController::class, 'registrarClub']);
    Route::get('/{subdomain}/is-admin', [\App\Http\Controllers\Api\ClubDashboardController::class, 'checkAdmin']);
    Route::get('/{subdomain}/dashboard', [\App\Http\Controllers\Api\ClubDashboardController::class, 'show']);
    Route::get('/{subdomain}/equipamientos', [\App\Http\Controllers\Api\ClubDashboardController::class, 'getEquipamientos']);
    Route::post('/{subdomain}/equipamientos', [\App\Http\Controllers\Api\ClubDashboardController::class, 'storeEquipamiento']);
    Route::put('/{subdomain}/equipamientos/{id}', [\App\Http\Controllers\Api\ClubDashboardController::class, 'updateEquipamiento']);
    Route::delete('/{subdomain}/equipamientos/{id}', [\App\Http\Controllers\Api\ClubDashboardController::class, 'destroyEquipamiento']);
    Route::post('/{subdomain}/canchas', [\App\Http\Controllers\Api\ClubDashboardController::class, 'storeCancha']);
    Route::put('/{subdomain}/canchas/{id}', [\App\Http\Controllers\Api\ClubDashboardController::class, 'updateCancha']);
    Route::delete('/{subdomain}/canchas/{id}', [\App\Http\Controllers\Api\ClubDashboardController::class, 'destroyCancha']);
    Route::delete('/{subdomain}/turnos/{id}', [\App\Http\Controllers\Api\ClubDashboardController::class, 'destroyTurno']);
    Route::post('/{subdomain}/turnos/{id}/cancelar', [\App\Http\Controllers\Api\ClubDashboardController::class, 'destroyTurno']);
    Route::get('/{subdomain}/clientes/verificar-email', [\App\Http\Controllers\Api\ClubDashboardController::class, 'verificarEmailCliente']);
    Route::post('/{subdomain}/clientes/enviar-otp', [\App\Http\Controllers\Api\ClubDashboardController::class, 'enviarOtpCliente']);
    Route::delete('/{subdomain}/turnos/{id}/liberar-fecha', [\App\Http\Controllers\Api\ClubDashboardController::class, 'liberarFechaPuntual']);
    Route::post('/{subdomain}/turnos/{id}/registrar-pago', [\App\Http\Controllers\Api\ClubDashboardController::class, 'registrarPagoTurno']);
    Route::post('/{subdomain}/turnos/{id}/enviar-recordatorio', [\App\Http\Controllers\Api\ClubDashboardController::class, 'enviarRecordatorioManual']);
    Route::get('/{subdomain}/turnos-fijos', [\App\Http\Controllers\Api\ClubDashboardController::class, 'getTurnosFijos']);
    Route::post('/{subdomain}/turnos-fijos', [\App\Http\Controllers\Api\ClubDashboardController::class, 'storeTurnoFijo']);
    Route::post('/{subdomain}/turnos-fijos/verificar-disponibilidad', [\App\Http\Controllers\Api\ClubDashboardController::class, 'verificarDisponibilidadTurnoFijo']);
    Route::post('/{subdomain}/turnos-fijos/renovar', [\App\Http\Controllers\Api\ClubDashboardController::class, 'renovarTurnoFijo']);
    Route::delete('/{subdomain}/turnos-fijos/serie', [\App\Http\Controllers\Api\ClubDashboardController::class, 'destroySerieTurnoFijo']);
    Route::put('/{subdomain}/configuracion', [\App\Http\Controllers\Api\ClubDashboardController::class, 'updateConfiguracion']);
    Route::put('/{subdomain}/horarios', [\App\Http\Controllers\Api\ClubDashboardController::class, 'updateHorarios']);
    Route::get('/{subdomain}/usuarios/buscar', [\App\Http\Controllers\Api\ClubDashboardController::class, 'buscarUsuarios']);
    Route::get('/{subdomain}/resumen-diario', [\App\Http\Controllers\Api\ClubDashboardController::class, 'resumenDiario']);
    Route::get('/{subdomain}/billeteras', [\App\Http\Controllers\Api\ClubDashboardController::class, 'getBilleteras']);
    Route::get('/{subdomain}/billeteras/{userId}/movimientos', [\App\Http\Controllers\Api\ClubDashboardController::class, 'getMovimientosClienteBilletera']);
    Route::post('/{subdomain}/billeteras/ajustar', [\App\Http\Controllers\Api\ClubDashboardController::class, 'ajustarSaldoBilletera']);

    // Protocolo de Cancelación Masiva por Lluvia y Vales de Crédito
    Route::post('/{subdomain}/cancelacion-lluvia/preview', [\App\Http\Controllers\Api\CancelacionLluviaController::class, 'preview']);
    Route::post('/{subdomain}/cancelacion-lluvia/ejecutar', [\App\Http\Controllers\Api\CancelacionLluviaController::class, 'ejecutar']);
    Route::get('/{subdomain}/vales', [\App\Http\Controllers\Api\ValeCreditoController::class, 'index']);
    Route::post('/{subdomain}/vales/{id}/reembolsar-efectivo', [\App\Http\Controllers\Api\ValeCreditoController::class, 'reembolsarEfectivo']);

    // Directorio y Gestión de Clientes (CRM del Club)
    Route::get('/{subdomain}/clientes', [\App\Http\Controllers\Api\ClubClienteController::class, 'index']);
    Route::get('/{subdomain}/clientes/sugerencias', [\App\Http\Controllers\Api\ClubClienteController::class, 'sugerencias']);
    Route::get('/{subdomain}/clientes/{id}', [\App\Http\Controllers\Api\ClubClienteController::class, 'show']);
    Route::post('/{subdomain}/clientes', [\App\Http\Controllers\Api\ClubClienteController::class, 'store']);
    Route::put('/{subdomain}/clientes/{id}', [\App\Http\Controllers\Api\ClubClienteController::class, 'update']);
    Route::delete('/{subdomain}/clientes/{id}', [\App\Http\Controllers\Api\ClubClienteController::class, 'destroy']);

    // Facturación B2B, Comisiones de Marketplace y Pasarelas de Pago de Clubes
    Route::get('/{subdomain}/facturacion/resumen', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'resumen']);
    Route::get('/{subdomain}/facturacion/facturas', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'facturas']);
    Route::post('/{subdomain}/facturacion/generar-factura', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'generarFactura']);
    Route::post('/{subdomain}/plan/cambiar', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'cambiarPlan']);
    Route::post('/{subdomain}/facturacion/pagar-mercadopago', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'pagarMercadoPago']);
    Route::post('/{subdomain}/facturacion/pagar-stripe', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'pagarStripe']);
    Route::post('/{subdomain}/facturacion/comprobante-transferencia', [\App\Http\Controllers\Api\ClubFacturacionController::class, 'subirComprobanteTransferencia']);

    // Branding, Plantillas y Sitio Web Whitelabel (Módulo F)
    Route::get('/{subdomain}/branding', [\App\Http\Controllers\Api\ClubBrandingController::class, 'show']);
    Route::get('/{subdomain}/branding/templates', [\App\Http\Controllers\Api\ClubBrandingController::class, 'templates']);
    Route::put('/{subdomain}/branding', [\App\Http\Controllers\Api\ClubBrandingController::class, 'update']);
    Route::post('/{subdomain}/branding/upload', [\App\Http\Controllers\Api\ClubBrandingController::class, 'upload']);
    Route::get('/{subdomain}/sitemap', [\App\Http\Controllers\Api\ClubBrandingController::class, 'sitemap']);


    // Páginas Institucionales CMS del Club (Módulo F)
    Route::get('/{subdomain}/paginas', [\App\Http\Controllers\Api\PaginaController::class, 'indexByClub']);
    Route::post('/{subdomain}/paginas', [\App\Http\Controllers\Api\PaginaController::class, 'storeByClub']);
    Route::post('/{subdomain}/paginas/upload-imagen', [\App\Http\Controllers\Api\PaginaController::class, 'uploadImagen']);
    Route::put('/{subdomain}/paginas/{id}', [\App\Http\Controllers\Api\PaginaController::class, 'updateByClub']);
    Route::delete('/{subdomain}/paginas/{id}', [\App\Http\Controllers\Api\PaginaController::class, 'destroyByClub']);
});

// Vales Digitales de Lluvia (Acceso público y autogestión de jugadores)
Route::get('/vales/{token}', [\App\Http\Controllers\Api\ValeCreditoController::class, 'showPublico']);
Route::post('/vales/{token}/canjear-billetera', [\App\Http\Controllers\Api\ValeCreditoController::class, 'canjearBilletera']);
Route::get('/clubs/{subdomain}/vales/{token}', [\App\Http\Controllers\Api\ValeCreditoController::class, 'showPublico']);

Route::get('/complejos/cercanos', [\App\Http\Controllers\Api\ComplejoController::class, 'cercanos']);

Route::prefix('auth')->group(function () {
    Route::post('/register', [\App\Http\Controllers\Api\AuthController::class, 'register']);
    Route::post('/login', [\App\Http\Controllers\Api\AuthController::class, 'login']);
    Route::post('/verify-otp', [\App\Http\Controllers\Api\OtpVerificationController::class, 'verifyOtp']);
    Route::post('/resend-otp', [\App\Http\Controllers\Api\OtpVerificationController::class, 'resendOtp']);
    Route::post('/send-otp', [\App\Http\Controllers\Api\OtpVerificationController::class, 'resendOtp']);

    // Recuperación de Contraseña (Forgot Password & Reset OTP)
    Route::post('/forgot-password', [\App\Http\Controllers\Api\PasswordResetController::class, 'forgotPassword']);
    Route::post('/reset-password', [\App\Http\Controllers\Api\PasswordResetController::class, 'resetPassword']);

    // Google OAuth 2.0
    Route::get('/google/redirect', [\App\Http\Controllers\Api\GoogleAuthController::class, 'redirect']);
    Route::get('/google/callback', [\App\Http\Controllers\Api\GoogleAuthController::class, 'callback']);
    Route::get('/google/dev-simulator', [\App\Http\Controllers\Api\GoogleAuthController::class, 'devSimulator']);
    Route::post('/google/dev-callback', [\App\Http\Controllers\Api\GoogleAuthController::class, 'devCallback']);
    Route::post('/google/token', [\App\Http\Controllers\Api\GoogleAuthController::class, 'tokenAuth']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout', [\App\Http\Controllers\Api\AuthController::class, 'logout']);
        Route::get('/me', [\App\Http\Controllers\Api\AuthController::class, 'me']);
        Route::get('/complejos', function (Request $request) {
            return response()->json([
                'data' => $request->user()->complejos()->with('tipoNegocio')->get(),
            ]);
        });
        Route::post('/fcm-token', [\App\Http\Controllers\Api\ComplejoController::class, 'updateFcmToken']);
    });
});

Route::prefix('webhooks')->group(function () {
    Route::post('/mercadopago', [\App\Http\Controllers\Api\PaymentWebhookController::class, 'handleMercadoPago']);
    Route::post('/mercadopago/club/{uuid}', [\App\Http\Controllers\Api\ClubCobrosController::class, 'webhookClub']);
    Route::get('/mercadopago/oauth/callback', [\App\Http\Controllers\Api\ClubCobrosController::class, 'oauthCallback']);
    Route::post('/stripe', [\App\Http\Controllers\Api\PaymentWebhookController::class, 'handleStripe']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/clubs/{subdomain}/metodos-cobro', [\App\Http\Controllers\Api\ClubCobrosController::class, 'getMetodosCobro']);
    Route::put('/clubs/{subdomain}/metodos-cobro', [\App\Http\Controllers\Api\ClubCobrosController::class, 'updateMetodosCobro']);
    Route::get('/clubs/{subdomain}/metodos-cobro/mp/auth-url', [\App\Http\Controllers\Api\ClubCobrosController::class, 'getMpAuthUrl']);
    Route::post('/clubs/{subdomain}/metodos-cobro/mp/desconectar', [\App\Http\Controllers\Api\ClubCobrosController::class, 'desconectarMp']);
    Route::get('/clubs/{subdomain}/transferencias-pendientes', [\App\Http\Controllers\Api\ClubCobrosController::class, 'getTransferenciasPendientes']);
    Route::post('/clubs/{subdomain}/transferencias-pendientes/{turnoId}/aprobar', [\App\Http\Controllers\Api\ClubCobrosController::class, 'aprobarTransferencia']);
    Route::post('/clubs/{subdomain}/transferencias-pendientes/{turnoId}/rechazar', [\App\Http\Controllers\Api\ClubCobrosController::class, 'rechazarTransferencia']);
});

Route::post('/assets/presigned-url', [\App\Http\Controllers\Api\AssetUploadController::class, 'generatePresignedUrl']);

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');






