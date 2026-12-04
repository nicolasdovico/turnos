# Plan: Vencimiento, Cancelación y Reembolso de Partidos Abiertos

> **Fecha:** 2026-12-03  
> **Módulo:** Partidos Abiertos & Split Payment (`GestionPartidosAbiertos.tsx`, `SplitPaymentController.php`, `SplitPaymentService.php`)  
> **Metodología:** TDD obligatorio (PHPUnit + Vitest)

---

## 1. Objetivo
Evitar que las convocatorias viejas/vencidas queden mezcladas sin control en el panel del club, alertar al administrador cuando una convocatoria expiró con dinero cobrado, y permitirle cancelarla manualmente con modal de confirmación, acreditación en billetera virtual y aviso automático por WhatsApp al jugador.

---

## 2. Alcance Técnico

### Etapa 1: Backend — Reembolso y Notificación WhatsApp (`SplitPaymentService`)
- **Reembolso a Billetera Virtual:** en `SplitPaymentService::cancelarPartidoAbierto`:
  - Verificar cada `PagoDividido` en estado `pagado`.
  - Acreditar el `monto` correspondiente en la billetera virtual del jugador dentro del club (`BilleteraService` / `MovimientoBilletera`), registrando el concepto `"Cancelación de convocatoria de partido abierto"`.
  - Liberar el turno asociado si corresponde.
- **Notificación WhatsApp al Jugador:**
  - Si el jugador tiene teléfono registrado, enviar mensaje vía `WhatsAppEvolutionService` con el texto aprobado:
    > Hola *[Nombre del Jugador]* 👋  
    > Te informamos desde *[Nombre del Club]* que la convocatoria del partido abierto del *[Fecha]* a las *[Hora] hs* en *[Nombre de la Cancha]* fue cancelada porque no se llegó a completar el cupo de jugadores.  
    > 💰 Acreditamos *$[Monto]* en tu *billetera virtual del club* para que puedas usar ese saldo a favor en tu próxima reserva, cuando lo creas necesario.  
    > ¡Te esperamos pronto en la cancha! 🎾⚽
- **Tests PHPUnit:**
  - Cancelar convocatoria con cuotas pagadas acredita el saldo en billetera virtual, libera el turno y despacha WhatsApp.

### Etapa 2: Frontend — Alertas, Filtros y Modal de Confirmación (`GestionPartidosAbiertos.tsx`)
- **Filtro Vigentes vs. Historial:**
  - Por defecto mostrar convocatorias vigentes (fecha/hora futura) y las **expiradas con pagos pendientes de reembolso**.
  - Agregar toggle/filtro *"Ver historial completo"* para consultar convocatorias pasadas ya cerradas/canceladas.
- **Alerta de Convocatorias Expiradas para el Administrador:**
  - Detectar convocatorias cuya fecha/hora ya pasó, no completaron cupo y tienen cuotas pagadas.
  - Mostrar banner de alerta en la parte superior de `GestionPartidosAbiertos.tsx` indicando cuántas convocatorias expiraron y el total a reembolsar, con acceso directo a cancelarlas.
- **Modal de Confirmación de Cancelación:**
  - Reemplazar cualquier confirmación nativa por un modal interactivo que muestre:
    - Datos del partido (fecha, hora, cancha).
    - Listado de jugadores que pagaron y el monto a acreditar en su billetera.
    - Botón de confirmación `"Confirmar Cancelación, Reembolsar y Avisar por WhatsApp"`.
- **Tests Vitest:**
  - Renderizado del banner de convocatorias expiradas.
  - Filtro vigentes/historial.
  - Apertura y confirmación del modal de cancelación.

---

## 3. Criterios de Aceptación
- [ ] El administrador ve claramente qué convocatorias expiraron con dinero pendiente de reembolso.
- [ ] Las convocatorias viejas ya cerradas no ensucian la vista principal por defecto.
- [ ] Al cancelar desde el modal, se acredita en billetera y se envía el WhatsApp aprobado.
- [ ] Suites PHPUnit y Vitest en verde.
