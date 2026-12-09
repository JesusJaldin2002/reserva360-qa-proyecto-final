# Reserva360 — Estrategia Integral de Aseguramiento de Calidad

Proyecto final del módulo **MDEISV3E107 · QA Automation y Estrategias de Testing Modernas** (Maestría MDEIS — UAGRM).

## Arquitectura del Sistema
- **Frontend + Gateway (`src/gateway.js`):** Puerto `3000` (o `$PORT` en Render). Sirve la interfaz web (`public/`), enruta `/api/inventory/*` y `/api/bookings/*` propagando `x-request-id`, y expone `/api/health` y `/api/metrics`.
- **Inventory API (`src/inventory.js`):** Puerto `4001`. Administra habitaciones en memoria (`R101`, `R102` disponibles; `R103` no disponible), disponibilidad (`GET /rooms/:id/availability`), reservas (`POST /rooms/:id/reserve`) y métricas (`/metrics`).
- **Booking API (`src/booking.js`):** Puerto `4002`. Valida datos de entrada (`customerName`, `roomId`, `nights` 1–30), consulta disponibilidad en Inventory API, solicita reserva y registra reservas (`CONFIRMED`).
- **Observabilidad (`src/observability.js`):** Logs JSON estructurados con `requestId`, latencia de alta resolución (`process.hrtime.bigint()`) y ventana deslizante de 1,000 muestras.
- **Control de aislamiento:** Endpoint `POST /api/admin/reset` (y `POST /admin/reset`) habilitado únicamente fuera de producción (`NODE_ENV !== "production"` y `ENABLE_TEST_RESET !== "false"`).

## Requisitos
- **Node.js 20+** (probado en Node.js 22 CI y Node.js 26 local)
- **npm**
- **Grafana k6** instalado en el sistema (para pruebas de rendimiento)

## Instalación y Arranque
```bash
npm ci
npm start
```
Abrir `http://localhost:3000`.

## Comandos de Pruebas Automatizadas

| Nivel | Comando | Descripción |
| :--- | :--- | :--- |
| **Sintaxis y Tipos** | `npm run validate:syntax && npx tsc --noEmit` | Verifica sintaxis Node.js y tipos TypeScript de Playwright. |
| **Integración** | `npm run test:integration` | 7 escenarios reales `Booking API ↔ Inventory API ↔ Gateway` (incluye concurrencia TOCTOU y 0 llamadas innecesarias en `400`). |
| **Contratos (Consumer)** | `npm run test:contract:consumer` | Pact V3 (`BookingAPI` → Mock Server) generando `tests/contract/pacts/BookingAPI-InventoryAPI.json`. |
| **Contratos (Provider)** | `npm run test:contract:provider` | Verificador Pact contra `InventoryAPI` real con `stateHandlers`. |
| **Contratos (Schema & Ruptura)** | `npm run test:contract:schema && npm run test:contract:breaking` | Validación estructural de payloads/errores + demostración automatizada de breaking change. |
| **Contratos (Suite completa)** | `npm run test:contract` | Ejecuta consumer, provider, schema y breaking-change en secuencia. |
| **UI / E2E (Playwright)** | `npm run test:ui` | 6 flujos críticos E2E (8 ejecuciones en Desktop Chromium + Mobile Chrome) con POM y Custom Fixtures. |
| **Resiliencia** | `npm run test:resilience` | Caída controlada (`503`), timeout acotado (`AbortSignal.timeout`) y recuperación post-fallo. |
| **Suite Funcional Completa** | `npm test` | Ejecuta Integración + Contratos + UI E2E + Resiliencia. |

## Pruebas de Rendimiento con Grafana k6
En una terminal levantar la aplicación (`npm start`) y en otra ejecutar:
```bash
npm run perf:smoke    # 1 VU, 1 min (Quality Gate en CI/CD)
npm run perf:load     # Ramp-up hasta 20 VUs, 5 min
npm run perf:stress   # Incrementos hasta 50 VUs, 8 min
npm run perf:spike    # Pico súbito a 40 VUs, 3 min 30 s
npm run perf:soak     # Carga sostenida 10 VUs, 15 min (opcional)
```

## Estructura de Entregables
- `qa-deliverables/00-intake/` — Análisis del enunciado y matriz de trazabilidad.
- `qa-deliverables/01-strategy/` — Documento `test-strategy.md`.
- `qa-deliverables/02-integration/` — Plan de pruebas de integración.
- `qa-deliverables/03-contract/` — Mapa de contratos Pact y esquemas.
- `qa-deliverables/04-ui-e2e/` — Matriz E2E Playwright.
- `qa-deliverables/05-performance/` — Reporte de rendimiento k6, resúmenes JSON y métricas de observabilidad.
- `qa-deliverables/06-cicd/` — Arquitectura del pipeline CI/CD y Quality Gates.
- `qa-deliverables/07-resilience/` — Matriz de resiliencia y brechas identificadas.
- `.github/workflows/cicd.yml` — Workflow automatizado en GitHub Actions + Render.
