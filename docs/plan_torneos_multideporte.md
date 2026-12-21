# Plan de Implementación: Gestor de Torneos, Fixtures & Tablas de Posiciones (Multideporte)

> **Documento de Referencia:** `docs/modulos_pendientes_roadmap.md` (Punto 1)  
> **Módulo / Plan:** `torneos` (Plan mínimo: Oro)  
> **Reglas Aplicables:** `RULES.md` (TDD obligatorio, `TenantScope`, `tenant.has_module:torneos`, prohibido `npm run build` en `saas_frontend`).

---

## 1. Arquitectura General & Alcance

El módulo `torneos` ya cuenta con una base en Laravel (`Torneo`, `EquipoTorneo`, `PartidoTorneo`, `TorneoFixtureService`, `TorneoController`). Este plan extiende esa base para soportar **todas las disciplinas deportivas del club**, **cobro de inscripciones**, **bloqueo automático de canchas**, **difusión pública/WhatsApp** y **panel interactivo en Next.js**.

---

## 2. Etapa 1: Base de Datos & Modelos (Backend Laravel 11)

1. **Migraciones de extensión en `torneos`, `equipos_torneo` y `partidos_torneo`:**
   - `torneos`:
     - `deporte_id` (FK nullable a `deportes`) / `deporte` (string).
     - `modalidad` (`individual` | `parejas` | `equipos`).
     - `sistema_puntuacion` (`sets_games` | `goles_puntos`).
     - `permite_empate` (boolean), `criterios_desempate` (JSON).
     - `reglamento` (text nullable) / `reglamento_pdf_url` (string nullable).
     - `premios` (JSON o text nullable).
     - `slug` (único por `complejo_id` para URL pública).
   - `equipos_torneo` (participantes/parejas/equipos):
     - `jugadores` (JSON: lista adaptable de 1, 2 o N jugadores con nombre/teléfono/DNI).
     - `restricciones_horarias` (text nullable).
     - `estado_pago` (`pendiente` | `senado` | `pagado`), `monto_pagado` (decimal), `metodo_pago`, `comprobante_url`.
   - `partidos_torneo`:
     - `turno_id` (FK nullable a `turnos` para vincular el bloqueo automático en `GrillaHoraria`).
     - `resultado_detalle` (JSON: sets/games/tie-break o goles/puntos/penales).
     - `es_walkover` (boolean default false).
2. **Tests unitarios de modelos y relaciones** (`php artisan test`).

---

## 3. Etapa 2: Lógica de Negocio & Servicios (Backend Laravel 11)

1. **Deportes disponibles por complejo (`TorneoController` / `ClubDashboardController`):**
   - Endpoint o payload que retorne exclusivamente los deportes propios del complejo (`deporte_principal` + deportes distintos de sus `canchas` activas).
2. **Inscripciones & Cobro (`TorneoInscripcionService`):**
   - Validación de cupo máximo y formato según `modalidad` (`individual`, `parejas`, `equipos`).
   - Registro de cobro en mostrador/caja (impactando en `CajaService`) o inicio de pago online B2C (Mercado Pago OAuth / transferencia bancaria con comprobante y bandeja de aprobación).
3. **Programación de partidos & Bloqueo en `GrillaHoraria`:**
   - Al asignar `cancha_id`, `fecha`, `hora_inicio` y `hora_fin` a un `PartidoTorneo`, crear/vincular un `Turno` reservado en BD (con `tipo = 'torneo'` / referencia al torneo) dentro de `DB::transaction()` + `SELECT FOR UPDATE` para evitar colisiones con reservas de clientes.
   - Si se reprograma o cancela el partido, liberar/actualizar el turno asociado.
4. **Carga de resultados, W.O. & Tabla de posiciones (`TorneoFixtureService`):**
   - Soporte para `sets_games` (pádel, tenis, vóley) y `goles_puntos` (fútbol, básquet, handball, con penales/alargue en playoffs).
   - Soporte para **Walkover (`es_walkover = true`)** con avance automático del ganador.
   - Cálculo de tabla de posiciones adaptable (PJ, PG, PE si `permite_empate`, PP, GF/SF, GC/SC, Dif, Pts) aplicando `criterios_desempate`.
5. **Difusión por WhatsApp (`WhatsAppEvolutionService`):**
   - Notificación automática al generarse el sorteo (primer cruce, día, hora, cancha y link público `/torneos/[slug]`) y al avanzar de ronda.
6. **Tests Feature en PHPUnit** (`TorneoMultideporteTest.php`):
   - Aislamiento `TenantScope`, `403 MODULE_NOT_ENABLED` sin plan Oro, filtro de deportes del club, bloqueo de cancha sin colisión, W.O., sets vs goles y cobros.

---

## 4. Etapa 3: Panel de Administración (`/panel` - Next.js 14)

1. **Componente `frontend/components/GestionTorneos.tsx`:**
   - Integración en la solapa `"torneos"` de `app/tenants/[subdomain]/panel/page.tsx` (con candado `🔒 Oro` si el plan no incluye el módulo).
   - **Alta de torneo:** selector de deporte filtrado a los del complejo, modalidad (`individual`/`parejas`/`equipos`), formato, cupo, precio, reglamento y premios.
   - **Gestión de inscriptos:** formulario dinámico según modalidad, campo de `restricciones_horarias`, estado de pago y acciones de cobro en mostrador / aprobación de transferencias.
   - **Programación & Grilla:** selector de día/hora/cancha que muestra restricciones horarias del inscripto y bloquea el turno en `GrillaHoraria` (badge `🏆 Torneo`).
   - **Cuadro (Bracket) & Tabla de posiciones:** vista interactiva de llaves (8vos, 4tos, semis, final), carga rápida de resultados adaptada al deporte + botón `W.O.`, y tabla de posiciones.
   - **Difusión:** botón *"Compartir por WhatsApp"* (resumen + link público) y exportación de placa/imagen limpia del cuadro o tabla para redes sociales.
2. **Registro de módulo:** activar `torneos` a `"produccion"` en `frontend/lib/modulesRegistry.ts`.
3. **Tests en Vitest (`GestionTorneos.test.tsx`)**.

---

## 5. Etapa 4: Portal Público del Torneo (`/torneos/[slug]` - Next.js 14)

1. **Página pública `app/tenants/[subdomain]/torneos/[slug]/page.tsx`:**
   - Vista sin login con información del torneo, reglamento y premios.
   - Cuadro/bracket en vivo, fixture con días/horarios/canchas, resultados y tabla de posiciones actualizada.
2. **Sección pública en home del club (`TorneosPublicSection.tsx`):**
   - Listado de torneos activos/en curso con enlace directo a `/torneos/[slug]`.

---

## 6. Criterio de Aceptación (Definition of Done)

- Suite Backend (`php artisan test`) 100% en verde.
- Suite Frontend (`npm test` con Vitest en `saas_frontend`) 100% en verde.
- Actualización de `status.md`, `progress.txt` y `docs/modulos_pendientes_roadmap.md`.
