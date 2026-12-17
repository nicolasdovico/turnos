# Caso de Uso: Persistencia y Visualización de Turno Bloqueado Post-Login

## 1. Contexto y Problema Actual
En la plataforma SaaS de reservas deportivas multitenant, un jugador puede seleccionar un horario disponible en la grilla de un club (`GrillaHoraria.tsx`) y bloquearlo temporalmente (TTL de 10 minutos en Redis mediante `POST /api/turnos/bloquear-temporal`).

Si el jugador **no está logueado** al momento de bloquear el turno:
1. Al hacer clic en **Confirmar Reserva**, el sistema le solicita iniciar sesión (ya sea dentro del modal, en `/login`, o mediante Google SSO).
2. Tras autenticarse, el navegador vuelve a la página pública del club (ej. `http://[subdominio].localhost:8080/`).
3. **Problema:** Al recargar la grilla ya logueado, el componente se inicializa por defecto en la **primera cancha** y la **fecha de hoy**. Si el jugador había bloqueado un turno en **otra cancha** (ej. Cancha 2) o en **otra fecha** (ej. mañana), pierde el foco de su reserva y la píldora **`Tu Reserva en Curso`** no se muestra (o muestra `NaN:NaN` en el contador).

---

## 2. Objetivo
Garantizar que, cuando un jugador bloquea un turno como visitante y luego inicia sesión, al regresar a la grilla del club:
- No pierda su bloqueo temporal.
- La grilla lo ubique automáticamente en la cancha y fecha del turno bloqueado.
- La píldora **`Tu Reserva en Curso`** sea visible **siempre** (incluso si luego navega manualmente a otra cancha u otra fecha) con el contador regresivo real.
- Al hacer clic en **Confirmar Reserva** desde la píldora, se abra el modal directo en el paso de pago (**Paso 2**).

---

## 3. Actores y Precondiciones
- **Actor principal:** Jugador / Cliente (inicialmente no autenticado).
- **Precondiciones:**
  - El club tiene el módulo `reservas` activo y al menos una cancha disponible.
  - El bloqueo temporal en Redis (`POST /api/turnos/bloquear-temporal`) devuelve `token_reserva` (UUID) y `ttl` (por defecto `600` segundos).

---

## 4. Flujo Principal (Paso a Paso)

1. **Bloqueo como visitante:**
   - El jugador ingresa a `http://[subdominio].localhost:8080/`.
   - Selecciona una cancha (ej. **Cancha 2**) y una fecha (ej. **18/12/2026**).
   - Hace clic en un horario libre (ej. **09:00 hs**).
   - El frontend llama a `POST /api/turnos/bloquear-temporal` y recibe `{ token_reserva, ttl }`.
   - El frontend persiste el bloqueo en `localStorage` bajo una clave específica del subdominio (ej. `pending_lock_${subdomain}`) con:
     - `canchaId`, `fecha`, `horaInicio`, `horaFin`, `tokenReserva`, `expiresAt` (`Date.now() + ttl * 1000`), `precio` y metadatos de tarifa.
2. **Inicio de sesión:**
   - El jugador hace clic en **Confirmar Reserva**, elige loguearse con su cuenta existente (en el modal, en `/login` o vía Google SSO) y completa la autenticación.
3. **Retorno a la grilla del club (`http://[subdominio].localhost:8080/`):**
   - `GrillaHoraria.tsx` detecta que `currentUser` está autenticado y consulta `localStorage.getItem('pending_lock_' + subdomain)`.
   - Valida que el bloqueo no haya expirado (`expiresAt > Date.now()`).
4. **Comportamiento esperado en pantalla:**
   - **Subpunto 4.1 — Foco automático:** La grilla cambia automáticamente `canchaId` y `fecha` a los del turno bloqueado (ej. **Cancha 2**, **18/12/2026**).
   - **Subpunto 4.2 — Píldora visible:** Se renderiza arriba de la grilla la píldora **`Tu Reserva en Curso (1)`** mostrando:
     - Horario (`⏰ 09:00 - 10:00 hs`).
     - Contador regresivo en formato `MM:SS` calculado desde `expiresAt` (nunca `NaN:NaN`).
     - Botones **`Confirmar Reserva`** y **`Cancelar`**.
   - **Subpunto 4.3 — Persistencia al cambiar de cancha o fecha:** Si el jugador cambia manualmente a otra cancha (ej. **Cancha 1**) o a otra fecha (ej. **hoy**), la píldora **`Tu Reserva en Curso`** **debe seguir visible** arriba de la grilla con su contador activo, sin borrarse ni resetearse.
   - **Subpunto 4.4 — Confirmación directa:** Al hacer clic en **`Confirmar Reserva`** en la píldora, se abre el modal de checkout directamente en el **Paso 2 (`2. Pago y confirmación`)** sin volver a pedirle datos de login.
5. **Limpieza:**
   - La clave `pending_lock_${subdomain}` en `localStorage` **solo** se elimina cuando:
     - El jugador confirma la reserva.
     - El jugador hace clic en **Cancelar / Liberar**.
     - El bloqueo expira (`expiresAt <= Date.now()`).
   - **Nunca** debe eliminarse al cambiar de `canchaId` o `fecha`.

---

## 5. Reglas de Seguridad y Concurrencia
- **Aislamiento por navegador/usuario:** El bloqueo se guarda en el `localStorage` del navegador del usuario que lo creó junto con su `tokenReserva` UUID único. Otros usuarios en otros dispositivos no tienen acceso a ese token, por lo que no hay riesgo de que un usuario confirme el turno bloqueado por otro.
- Si el bloqueo tiene un `userId` asociado, solo se restaura si `lock.userId === currentUser.id` (o si fue creado como invitado en ese mismo navegador, `!lock.userId`).

---

## 6. Archivos y Puntos Clave del Código
- **Frontend:**
  - `frontend/components/GrillaHoraria.tsx`:
    - Estado `activeLock`, `remainingSeconds`, `canchaId`, `fecha`, `checkoutStep`.
    - `visibleRetainedLocks` (debe incluir el bloqueo activo incluso cuando `activeLock.canchaId !== canchaId || activeLock.fecha !== fecha`, pasando `ttl_restante` y `remainingSeconds` numéricos).
    - `fetchDisponibilidad` (no debe limpiar `activeLock` ni `pending_lock_${subdomain}` si el bloqueo pertenece a otra cancha/fecha).
- **Backend:**
  - `backend/app/Http/Controllers/Api/TurnoBloqueoController.php` (`POST /api/turnos/bloquear-temporal`, `POST /api/turnos/liberar-bloqueo`).
  - `backend/app/Services/ReservaLockService.php` (locks en Redis).

---

## 7. Criterios de Aceptación (QA)
1. Bloquear como visitante la **Cancha 2** para **mañana** → loguearse → al volver a `/` la grilla muestra **Cancha 2** y **mañana** seleccionados.
2. La píldora **`Tu Reserva en Curso`** aparece visible con el contador corriendo (`09:xx`, sin `NaN:NaN`).
3. Cambiar manualmente a **Cancha 1** y a **hoy** → la píldora **`Tu Reserva en Curso`** sigue visible arriba con el contador corriendo.
4. Hacer clic en **`Confirmar Reserva`** en la píldora → abre el modal directo en **Paso 2 (`Pago y confirmación`)** y permite finalizar la reserva.
5. Suite de tests `docker exec saas_frontend npm test -- tests/GrillaHoraria.test.tsx` en verde.
