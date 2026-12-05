# Plan: Pasarelas de Cobro B2C Propias por Club (Descentralizado)

> **Fecha:** 2026-12-05  
> **Referencia:** `docs/modulos_pendientes_roadmap.md` (Punto 5)  
> **Alcance:** Mercado Pago propio vía **OAuth ("Conectar con Mercado Pago")** + Webhook automático, y **Transferencia Bancaria propia** (CBU/CVU/Alias). *Sin ingreso manual de tokens ni Stripe.*

---

## 1. Objetivo
Permitir que cada club configure sus propios medios de cobro B2C de forma simple y segura, para que las señas, pagos totales de turnos y cuotas de Partidos Abiertos ingresen **directamente a la cuenta del club**, sin pasar por cuentas centralizadas de la plataforma.

---

## 2. Arquitectura Propuesta

### A. Transferencia Bancaria Propia (Validación Manual)
- **Datos por club (`complejos`):**
  - `banco_nombre`, `titular_cuenta`, `cbu_cvu`, `alias`, `instrucciones_transferencia` (opcional), `transferencia_activa` (boolean).
- **Flujo:**
  - En el checkout online del club (`GrillaHoraria.tsx` / `/split-pagos/[token]`), si `transferencia_activa === true`, se muestran los datos bancarios propios del club.
  - El jugador transfiere y sube/informa el comprobante; el turno queda pendiente de aprobación manual por el operador en `/panel`.

### B. Mercado Pago Propio vía OAuth (Confirmación Automática 24/7)
- **Configuración única de plataforma (`.env`):**
  - `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_OAUTH_REDIRECT_URI` (de la App oficial de TurnosFlow en Mercado Pago Developers).
- **Datos por club (`complejos`):**
  - `mp_access_token` (encriptado con `Crypt::encryptString`, nunca expuesto al frontend).
  - `mp_refresh_token` (encriptado con `Crypt::encryptString`, para renovación automática antes de los 180 días).
  - `mp_user_id` (ID de la cuenta de MP del club), `mp_token_expires_at` (timestamp), `mp_activo` (boolean).
- **Flujo de Vinculación (una sola vez):**
  1. El dueño del club hace clic en **"Conectar con Mercado Pago"** desde `/panel`.
  2. El backend genera un `state` firmado (con `complejo_id` + nonce temporal en Redis) y redirige a `https://auth.mercadopago.com/authorization`.
  3. El dueño inicia sesión en **su propia cuenta de Mercado Pago** y presiona **"Autorizar"**.
  4. Mercado Pago redirige al callback `GET /api/webhooks/mercadopago/oauth/callback?code=...&state=...`.
  5. El backend valida el `state` en Redis, intercambia el `code` por `access_token` + `refresh_token` + `user_id` y los guarda encriptados exclusivamente en ese `complejo_id`.
- **Flujo de Cobro y Webhook Multi-tenant:**
  1. Al iniciar un pago online de turno o cuota de Partido Abierto, el backend verifica si `mp_token_expires_at` está próximo a vencer y, de ser necesario, renueva el token automáticamente usando `mp_refresh_token`.
  2. Crea la preferencia de pago usando el `mp_access_token` del club con `notification_url` apuntando a `POST /api/webhooks/mercadopago/club/{complejo_uuid}`.
  3. Al recibir el Webhook de Mercado Pago, el backend consulta el pago usando el `mp_access_token` de ese club, valida `status === 'approved'` y confirma el turno/cuota automáticamente de forma atómica (`SELECT FOR UPDATE`).

---

## 3. Etapas de Implementación

### Etapa 1: Base de Datos, OAuth y Seguridad (Backend)
- Migración en `complejos` para campos bancarios y campos OAuth de Mercado Pago (`mp_access_token`, `mp_refresh_token`, `mp_user_id`, `mp_token_expires_at`, `mp_activo`).
- Endpoints protegidos para dueño/admin del club:
  - `GET /api/clubs/{subdomain}/metodos-cobro` (devuelve datos bancarios + estado de conexión OAuth de MP: conectado/desconectado y `mp_user_id`, nunca tokens).
  - `PUT /api/clubs/{subdomain}/metodos-cobro` (guarda datos bancarios).
  - `GET /api/clubs/{subdomain}/metodos-cobro/mp/auth-url` (genera URL OAuth con `state` firmado).
  - `POST /api/clubs/{subdomain}/metodos-cobro/mp/desconectar` (revoca/limpia credenciales OAuth del club).
- Callback público `GET /api/webhooks/mercadopago/oauth/callback` que valida `state` en Redis, guarda tokens encriptados y redirige de vuelta a `/panel`.

### Etapa 2: Checkout, Refresh Automático y Webhook Multi-tenant (Backend)
- Servicio `MercadoPagoClubService` con obtención y renovación automática de token por `complejo_id`.
- Endpoint `POST /api/webhooks/mercadopago/club/{uuid}` para confirmación automática de turnos y cuotas.
- Exponer en disponibilidad/branding público solo `transferencia_activa`, `alias`, `cbu_cvu`, `banco_nombre`, `titular_cuenta` y `mp_activo`.

### Etapa 3: Panel de Configuración, Aprobación de Transferencias y Checkout (Frontend)
- Nueva sub-pestaña en `/panel`: **"💳 Métodos de Cobro del Club"** con:
  - Sección **Transferencia Bancaria**: Banco, Titular, CBU/CVU, Alias y switch Activo/Inactivo.
  - Sección **Mercado Pago (OAuth)**: botón **"Conectar con Mercado Pago"** (o estado *"✅ Cuenta conectada"* + botón *"Desconectar"*).
- **Bandeja de Aprobación y Alertas de Transferencias en `/panel`:**
  - Vista rápida con badge contador (ej. `⏳ Transferencias (2)`), **alerta sonora (pitido) + toast** y notificación opcional de escritorio (`Notification API`) cuando un jugador informa una transferencia.
  - Muestra jugador, teléfono, cancha, fecha/hora, monto y comprobante/referencia adjunto.
  - Botón **"✅ Aprobar Transferencia"** (confirma el turno/cuota, registra el ingreso real en Caja Diaria y **envía WhatsApp al jugador** confirmando que su pago fue acreditado y el turno asegurado).
  - Botón **"❌ Rechazar"** (libera el turno para que vuelva a estar disponible y **avisa por WhatsApp al jugador**).
- **Checkout Público (`GrillaHoraria.tsx` y `/split-pagos/[token]`):**
  - Mostrar las opciones habilitadas por el club (Mercado Pago propio y/o Transferencia Bancaria).
  - Si elige **Transferencia Bancaria**: mostrar CBU/CVU, Alias y Banco del club, más el formulario para adjuntar el comprobante / número de operación y el botón **"Informar Transferencia"**.

### Etapa 4: Tests (TDD)
- **PHPUnit:** generación/validación de `state` OAuth, guardado encriptado, refresh automático de token, aislamiento multi-tenant y webhook por club.
- **Vitest:** pantalla de configuración en `/panel` y visualización de medios de cobro en checkout.
