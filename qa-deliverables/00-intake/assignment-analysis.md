# Análisis de Asignación y Descubrimiento del Repositorio — Reserva360

## 1. Resumen del Enunciado
El proyecto final del módulo **MDEISV3E107 · QA Automation y Estrategias de Testing Modernas** consiste en diseñar, automatizar, ejecutar y documentar una **estrategia integral de aseguramiento de calidad** para **Reserva360**, una aplicación distribuida de reservas hoteleras compuesta por un Gateway/UI y dos APIs REST independientes (`Inventory API` y `Booking API`). El objetivo no es desarrollar nuevas funciones de negocio sino validar el sistema a través de múltiples niveles: Estrategia, Integración, Contratos, UI/E2E, Rendimiento/Observabilidad, Resiliencia y CI/CD con Quality Gates.

## 2. Requisitos e IDs de Aceptación

| ID | Área | Requisito Obligatorio | Criterio de Aceptación / Mínimo |
| :--- | :--- | :--- | :--- |
| **REQ-STR-01** | Test Strategy | Estrategia integral de calidad y análisis de riesgos | ≥ 5 riesgos priorizados (Prob × Impacto + mitigación), arquitectura, alcance, fuera de alcance, niveles, herramientas, ambientes/datos, criterios entrada/salida/suspensión/reanudación, Quality Gates y métricas. |
| **REQ-INT-01** | Integración | Reserva exitosa (`Booking API` ↔ `Inventory API`) | `POST /bookings` retorna `201 CONFIRMED` y `Inventory API` marca habitación no disponible. |
| **REQ-INT-02** | Integración | Habitación no disponible | `POST /bookings` retorna `409 ROOM_UNAVAILABLE` sin registrar reserva confirmada. |
| **REQ-INT-03** | Integración | Habitación inexistente | Propaga `404 ROOM_NOT_FOUND` de forma controlada sin crear reserva. |
| **REQ-INT-04** | Integración | Datos inválidos | `Booking API` retorna `400 VALIDATION_ERROR` sin invocar innecesariamente `Inventory API`. |
| **REQ-INT-05** | Integración | Fallo de `Inventory API` | `Booking API` responde `503 INVENTORY_SERVICE_UNAVAILABLE` y no registra reserva. |
| **REQ-INT-06** | Integración (Extra) | Concurrencia / doble intento simultáneo | Dos intentos paralelos sobre `R101`: exactamente 1 `201` y 1 `409`, sin reservas inconsistentes. |
| **REQ-CON-01** | Contrato | Disponibilidad exitosa (`200`) | Pact `GET /rooms/R101/availability` verifica método, path, `200`, `Content-Type` y esquema `{ roomId, available, checkedAt }`. |
| **REQ-CON-02** | Contrato | Habitación inexistente (`404`) | Pact `GET /rooms/R999/availability` verifica `404` y `{ error: { code, message } }`. |
| **REQ-CON-03** | Contrato | Reserva inventario exitosa (`200`) | Pact `POST /rooms/R101/reserve` verifica `200` y `{ roomId, reserved, status: "HELD" }`. |
| **REQ-CON-04** | Contrato | Conflicto al reservar (`409`) | Pact `POST /rooms/R102/reserve` (ocupada) verifica `409` y `{ error: { code: "ROOM_UNAVAILABLE", message } }`. |
| **REQ-CON-05** | Contrato | Respuesta de error estable del proveedor | Pact `POST /rooms/R999/reserve` (`404`) + JSON Schema + demostración de breaking change detectado en CI. |
| **REQ-UI-01** | UI / E2E | Carga inicial y habitaciones disponibles | UI muestra estado `"Servicios operativos"`, `R101`/`R102` `Disponible` y `R103` `No disponible`. |
| **REQ-UI-02** | UI / E2E | Habitación no disponible no seleccionable | `R103` no aparece en `<select id="roomId">`. |
| **REQ-UI-03** | UI / E2E | Reserva válida completa y confirmación | Completar formulario y confirmar muestra `"Reserva B0001 confirmada correctamente."`. |
| **REQ-UI-04** | UI / E2E | Validación comprensible ante entrada inválida/incompleta | Bloqueo HTML5 en campos vacíos + mensaje backend comprensible en `#message` ante datos inválidos. |
| **REQ-UI-05** | UI / E2E | Actualización post-reserva | Habitación reservada pasa a `No disponible`, desaparece del `<select>` y aparece en `#booking-list`. |
| **REQ-PRF-01** | Rendimiento k6 | 4 escenarios diferenciados + thresholds | Smoke (1 VU, 1m), Load (hasta 20 VUs, 5m), Stress (hasta 50 VUs, 8m), Spike (pico 40 VUs, 3.5m); `http_req_failed < 1%`, `p95 GET < 800ms`, `p95 POST < 1500ms`, métricas separadas GET vs POST y correlación con observabilidad. |
| **REQ-CICD-01** | CI/CD | Pipeline GitHub Actions + Quality Gates | Triggers `pull_request` y `push` a `main`; instalación reproducible (`npm ci`), sintaxis/build, integración, contratos, UI, Smoke k6, artifacts, bloqueo ante fallo y deploy controlado a Render + smoke post-deploy. |
| **REQ-RES-01** | Resiliencia | Tolerancia y recuperación acotada | Verificación segura de caída de dependencia (`503`), timeout acotado y recuperación tras restauración. |

## 3. Mapa Real de Servicios y Endpoints (Verificado en Código Fuente)

| Servicio | Archivo | Puerto | Responsabilidad y Endpoints Reales |
| :--- | :--- | :---: | :--- |
| **Orquestador** | `src/dev.js` | N/A | Lanza los 3 procesos Node (`inventory`, `booking`, `gateway`), respetando `process.env.PORT \|\| "3000"`. |
| **Inventory API** | `src/inventory.js` | `4001` | Inventario en memoria (`R101` $120 disp., `R102` $85 disp., `R103` $150 no disp.). Endpoints: `GET /health`, `GET /metrics`, `GET /rooms`, `GET /rooms/:id`, `GET /rooms/:id/availability`, `POST /rooms/:id/reserve` (`200 HELD` / `409` / `404`), `POST /admin/reset` (deshabilitado en producción). |
| **Booking API** | `src/booking.js` | `4002` | Valida (`customerName`, `roomId`, `nights` 1–30), consulta `GET /rooms/:id/availability` y ejecuta `POST /rooms/:id/reserve` en `Inventory API`. Endpoints: `GET /health`, `GET /metrics`, `GET /bookings`, `POST /bookings` (`201 CONFIRMED` / `400` / `404` / `409` / `503`), `POST /admin/reset` (deshabilitado en producción). |
| **Frontend + Gateway** | `src/gateway.js` + `public/` | `3000` (`$PORT`) | Sirve UI estática (`public/`), enruta `/api/inventory/*` → Inventory y `/api/bookings/*` → Booking con propagación de `x-request-id`, expone `GET /api/health`, `GET /api/metrics` y `POST /api/admin/reset` (solo no-producción). |

## 4. Hechos Conocidos, Discrepancias y Supuestos
1. **Agotamiento en memoria de `R101` y `R102`:** El catálogo base contiene únicamente 2 habitaciones disponibles (`R101`, `R102`). Al reservarse, quedan con `available: false` hasta reinicio o `POST /api/admin/reset`.
2. **Validación HTML5 en UI:** `public/index.html` posee atributos `required`, `minlength="2"`, `min="1"` y `max="30"`. Un envío vacío activa validación nativa del navegador; un valor con espacios (`"   "`) supera `minlength="2"` y dispara la validación de servidor (`400 VALIDATION_ERROR`) visible en `#message`.
3. **Observabilidad añadida no intrusiva (`src/observability.js`):** Se añadió middleware de logs JSON con `process.hrtime.bigint()`, correlación por `x-request-id` y métricas en ventana deslizante de 1,000 muestras sin alterar las reglas funcionales originales.
4. **Resiliencia con timeout opcional:** `Booking API` soporta `INVENTORY_TIMEOUT_MS` (por defecto `0` / sin cambio al flujo base; configurable en pruebas de resiliencia o entornos productivos).
