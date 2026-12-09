# Mapa de Contratos y Verificación — Reserva360

## 1. Estrategia y Justificación Técnica
Se implementó **Consumer-Driven Contract Testing** con **Pact JS (`@pact-foundation/pact`, `PactV3` + `Verifier`)**, complementado con validación estructural de esquemas JSON (`schema-contract.test.js`) y demostración automatizada de ruptura (*breaking change*):
- **Consumidor:** `BookingAPI` (`src/booking.js`)
- **Proveedor:** `InventoryAPI` (`src/inventory.js`)
- **Independencia frente a integración:** En `booking.consumer.test.js`, `BookingAPI` consume un **Mock Server de Pact** para generar [BookingAPI-InventoryAPI.json](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/contract/pacts/BookingAPI-InventoryAPI.json). En `inventory.provider.test.js`, Pact `Verifier` reproduce esas interacciones directamente sobre `InventoryAPI` real con `stateHandlers`.

## 2. Mapa de Contratos Pact (7 interacciones verificadas)

| ID | Operación (Método + Ruta) | Provider State (`.given`) | Código HTTP | Reglas de Matching y Campos Verificados |
| :--- | :--- | :--- | :---: | :--- |
| **CON-01** | `GET /rooms/R101/availability` | `R101 exists and is available` | `200` | `Content-Type: application/json`; `roomId: "R101"`, `available: boolean(true)`, `checkedAt: regex ISO-8601`. |
| **CON-02** | `GET /rooms/R999/availability` | `R999 does not exist` | `404` | `error.code: "ROOM_NOT_FOUND"`, `error.message: string(...)`. |
| **CON-03** | `POST /rooms/R101/reserve` | `R101 exists and is available` | `200` | `roomId: "R101"`, `reserved: boolean(true)`, `status: "HELD"`. |
| **CON-04** | `GET /rooms/R103/availability` | `R103 exists and is unavailable` | `200` | `roomId: "R103"`, `available: boolean(false)`, `checkedAt: regex ISO-8601`. |
| **CON-05** | `GET /rooms/R102/availability` + `POST /rooms/R102/reserve` | `R102 exists and is available` / `R102 is no longer available due to concurrent reservation` | `200` / `409` | Disponibilidad `200` seguida de conflicto `409` `{ error: { code: "ROOM_UNAVAILABLE", message: string } }`. |
| **CON-06** | `POST /rooms/R999/reserve` | `R999 does not exist` | `404` | Respuesta de error estable al reservar habitación inexistente `{ error: { code: "ROOM_NOT_FOUND", message: string } }`. |

## 3. Validación de Esquemas y Ruptura de Contrato
- [schema-contract.test.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/contract/schema-contract.test.js): 3 pruebas verificando propiedades exactas, regex de IDs (`/^B\d{4}$/`) y formato invariante `{ error: { code, message } }`.
- [breaking-change.test.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/contract/breaking-change.test.js): Simula un proveedor incompatible (`available → isAvailable`, `status → holdStatus`); Pact `Verifier` detecta 4 fallos contractuales y rechaza el cambio.

## 4. Comandos y Resultado Local Observado
- `npm run test:contract:consumer`: `5/5 PASS` (`989 ms`)
- `npm run test:contract:provider`: `1/1 PASS` (7 interacciones verificadas, `1375 ms`)
- `npm run test:contract:schema`: `3/3 PASS` (`421 ms`)
- `npm run test:contract:breaking`: `1/1 PASS` (`1202 ms`)
