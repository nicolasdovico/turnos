# Plan de Implementación: Grilla Elástica & Turnos Espontáneos (Anti-Baches)

> **Fecha:** 2026-12-03  
> **Referencia:** `docs/implementar_grilla_elastica.md` y `docs/modulos_pendientes_roadmap.md`  
> **Metodología:** TDD obligatorio (PHPUnit en Backend + Vitest en Frontend)

---

## 1. Objetivo
Resolver la pérdida de facturación por bloques horarios fijos de 90 minutos cuando una cancha queda libre pasado el horario de inicio del bloque, permitiendo:
1. **Grilla Elástica (paso de 30 minutos):** ofrecer inicios intermedios sin colisiones y protegiendo la rentabilidad mediante un algoritmo **Anti-Baches (Gap Prevention)**.
2. **Turno Espontáneo en Mostrador:** permitir al administrador cargar un turno inmediato ("Ahora / Personalizado") cuando llegan jugadores sin reserva previa a una cancha libre.

---

## 2. Alcance Técnico por Etapas

### Etapa 1: Base de Datos y Configuración de Cancha (Backend)
- **Migración:** agregar columna booleana `grilla_elastica` (default `false`) a la tabla `canchas`.
- **Modelo `Cancha`:** incluir `grilla_elastica` en `$fillable` y `$casts` (`boolean`).
- **Controlador (`ClubDashboardController`):** aceptar y validar `grilla_elastica` (`nullable|boolean`) en `storeCancha` y `updateCancha`.

### Etapa 2: Algoritmo Elástico & Anti-Baches en `DisponibilidadService` (Backend + TDD)
- **Granularidad dinámica:**
  - La duración del turno (`$duracionMinutos`) se obtiene dinámicamente de la configuración de la cancha / horario de atención (ej. 60, 90, 120 min), nunca fija en 90 min.
  - Si `cancha->grilla_elastica === false`: mantener el comportamiento actual (bloques fijos de `$duracionMinutos` desde apertura).
  - Si `cancha->grilla_elastica === true`: iterar candidatos de inicio cada **30 minutos** (`$stepMinutos = 30`), evaluando bloques de `[inicio, inicio + $duracionMinutos]`.
- **Validación de colisiones:** descartar cualquier candidato `[inicio, inicio + duracion]` que se superponga con turnos `reservado` / `bloqueado` en PostgreSQL o con locks activos en Redis.
- **Algoritmo Anti-Baches (Gap Prevention):**
  - El umbral mínimo útil es la propia duración del turno de la cancha (`$duracionMinutos`, ej. 60 min en fútbol o 90 min en pádel).
  - Para cada slot candidato disponible, verificar:
    - Hueco previo respecto al turno anterior: si existe un hueco `> 0` y `< $duracionMinutos`, evaluar si es un bache muerto.
    - Hueco posterior hasta el siguiente turno reservado o hasta el `hora_cierre` del club: si queda un hueco `> 0` y `< $duracionMinutos`, **descartar** el slot candidato para evitar dejar tiempo muerto invendible.
- **Tests PHPUnit:**
  - Cancha con `grilla_elastica = false` mantiene bloques fijos.
  - Cancha con `grilla_elastica = true` genera slots cada 30 min.
  - No se generan slots que colisionen con turnos existentes o locks en Redis.
  - Se descartan slots que dejen baches `< 60` min antes de otro turno o del cierre.

### Etapa 3: Configuración y Turno Espontáneo en Panel (Frontend + TDD)
- **Configuración en Cancha (`panel/page.tsx`):**
  - Agregar checkbox/toggle *"Permitir horarios elásticos / dinámicos (paso de 30 min)"* en el modal de alta y edición de canchas.
- **Botón "Turno Ahora / Espontáneo" (`GrillaHoraria.tsx`):**
  - Agregar botón de acción rápida en la cabecera de la grilla del panel.
  - Modal rápido que consulta la disponibilidad en vivo al abrirse, preselecciona canchas libres en el horario actual (o próximo múltiplo de 15/30 min), permite ajustar duración/precio y reutiliza el autocompletado de clientes.
  - **Sin refresco automático por timer** en la grilla del panel para no interrumpir al operador mientras trabaja; la grilla se actualiza tras acciones del usuario (crear/editar turno, cambiar fecha/pestaña) y al abrir el modal de turno espontáneo.
- **Tests Vitest:**
  - Verificar renderizado y envío del campo `grilla_elastica` en el formulario de cancha.
  - Verificar apertura del modal de turno espontáneo y creación exitosa.

---

## 3. Criterios de Aceptación
- [ ] Migración aplicada sin afectar canchas existentes (`grilla_elastica = false` por defecto).
- [ ] Suite completa de PHPUnit en verde.
- [ ] Suite completa de Vitest en verde (sin ejecutar `next build` en el contenedor dev).
- [ ] Actualización de `status.md` y `progress.txt` al finalizar.
