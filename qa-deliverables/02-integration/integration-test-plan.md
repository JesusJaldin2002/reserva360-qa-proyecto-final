# Plan y Reporte de Pruebas de Integración — Reserva360

## 1. Alcance y Fronteras Verificadas
Las pruebas de integración ubicadas en [booking-inventory.integration.test.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/integration/booking-inventory.integration.test.js) ejercitan las fronteras HTTP reales entre:
- **Booking API (`src/booking.js`)** ↔ **Inventory API (`src/inventory.js`)**
- **Frontend Gateway (`src/gateway.js`)** ↔ **Booking API / Inventory API**

Se utiliza [server-harness.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/helpers/server-harness.js) para levantar instancias reales e independientes en puertos efímeros (`127.0.0.1:0`), invocando `POST /api/admin/reset?resetMetrics=true` antes de cada escenario (`beforeEach`) para garantizar determinismo y aislamiento completo.

## 2. Escenarios Implementados (7 escenarios)

| ID | Requisito | Escenario | Setup y Datos | Resultado Esperado y Efectos Secundarios |
| :--- | :--- | :--- | :--- | :--- |
| **INT-01** | REQ-INT-01 | Reserva exitosa (`Booking` ↔ `Inventory`) | `R101` disponible (`true`). `POST /bookings` (`Ana Pérez`, `R101`, `nights: 2`). | HTTP `201`, `status: "CONFIRMED"`, `id: "B0001"`. `GET /rooms/R101/availability` pasa a `available: false` y `GET /bookings` contiene exactamente 1 reserva. |
| **INT-02** | REQ-INT-02 | Habitación no disponible (`409`) | `R103` no disponible (`false`). `POST /bookings` (`Carlos Ruiz`, `R103`, `nights: 3`). | HTTP `409`, `error.code: "ROOM_UNAVAILABLE"`. `GET /bookings` sigue vacío (`0`) y `R103` permanece `available: false`. |
| **INT-03** | REQ-INT-03 | Habitación inexistente (`404`) | `R999` inexistente. `POST /bookings` (`Lucía Gómez`, `R999`, `nights: 1`). | HTTP `404`, `error.code: "ROOM_NOT_FOUND"`. `GET /bookings` sigue vacío (`0`). |
| **INT-04** | REQ-INT-04 | Datos inválidos sin invocar inventario | 5 payloads inválidos (`customerName: "   "`, `nights: 0`, `31`, `1.5`, sin `roomId`). | HTTP `400`, `error.code: "VALIDATION_ERROR"`. Al consultar `GET /metrics` en `Inventory API`, `requestCount === 0` (demuestra que no hubo llamadas innecesarias a Inventario). |
| **INT-05** | REQ-INT-05 | Fallo de `Inventory API` (`503`) | Se detiene el servidor `Inventory API` antes del `POST /bookings`. | HTTP `503`, `error.code: "INVENTORY_SERVICE_UNAVAILABLE"`. `GET /bookings` permanece con `0` reservas. |
| **INT-06** | REQ-INT-06 | Concurrencia / doble intento simultáneo | Dos `POST /bookings` concurrentes (`Promise.all`) sobre `R101`. | Respuestas `[201, 409]`: solo 1 cliente confirma, el segundo recibe `ROOM_UNAVAILABLE`, `GET /bookings` registra exactamente 1 reserva y `R101` queda `available: false`. |
| **INT-07** | REQ-INT-01 | Enrutamiento Gateway + correlación `x-request-id` | Solicitudes vía `Gateway`: `/api/health`, `/api/inventory/rooms`, `/api/bookings/bookings` con header `x-request-id`. | `200 UP`, lista de 3 habitaciones, `201` en reserva de `R102` con `x-request-id` propagado y devuelto al cliente. |

## 3. Comando de Ejecución
```bash
npm run test:integration
```
