# Informe Final Consolidado (QA Project Handoff) — Reserva360

## 1. Resumen Ejecutivo
Se diseñó, implementó, automatizó y ejecutó de extremo a extremo la estrategia integral de aseguramiento de calidad para **Reserva360** (`Gateway :3000`, `Inventory API :4001`, `Booking API :4002`), cubriendo el 100% de los entregables y criterios de evaluación del proyecto final:
- **Estrategia basada en riesgos (`test-strategy.md`)**: 7 riesgos priorizados (`R1`–`R7`), pirámide de pruebas, criterios de entrada/salida/suspensión/reanudación y 5 Quality Gates.
- **Integración (`7/7 PASS`)**: Validación de fronteras reales `Booking ↔ Inventory ↔ Gateway`, efectos secundarios, rechazo temprano en `400` sin llamadas a inventario (`requestCount === 0`) y concurrencia TOCTOU (`Promise.all` → `[201, 409]`).
- **Contratos (`PactV3 + Verifier + JSON Schema + Breaking Change`)**: 7 interacciones verificadas entre `BookingAPI` e `InventoryAPI`, más demostración automática de detección de incompatibilidades.
- **UI / E2E Playwright (`8/8 PASS`)**: 6 escenarios con Page Object Model (`BookingPage`), Custom Fixtures y ejecución en `chromium` y `mobile-chrome`.
- **Rendimiento k6 + Observabilidad (`4 escenarios PASS`)**: Smoke (`1m`), Load (`5m`, 20 VUs), Stress (`8m`, 50 VUs) y Spike (`3m30s`, 40 VUs) con separación de métricas GET vs. POST, correlación por `x-request-id` en logs JSON y `/api/metrics`.
- **Resiliencia (`3/3 PASS`)**: Caída controlada (`503`), timeout acotado (`AbortSignal.timeout`) y recuperación automática.
- **CI/CD GitHub Actions + Render**: Pipeline en verde (`Run 48233485242`, `3m 10s`) con despliegue verificado en `https://reserva360-qa-proyecto-final.onrender.com` y experimento real de fallo bloqueando el Quality Gate (`Run 48233994506`, `43s`).

## 2. Cobertura de Requisitos
Ver detalle completo en [traceability-matrix.md](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/qa-deliverables/00-intake/traceability-matrix.md). Todos los requisitos obligatorios (`REQ-STR-01`, `REQ-INT-01..06`, `REQ-CON-01..05`, `REQ-UI-01..05`, `REQ-PRF-01`, `REQ-RES-01`, `REQ-CICD-01`) cuentan con artefacto ejecutable y evidencia real en estado **`PASS`**.

## 3. Comandos Ejecutados y Resultados Observados

| Comando | Alcance | Resultado Real |
| :--- | :--- | :--- |
| `npm run validate:syntax && npx tsc --noEmit` | Sintaxis JS y tipado TS | **PASS** (exit 0) |
| `npm run test:integration` | 7 escenarios (`INT-01..07`) | **PASS** (`7/7`, `782 ms`) |
| `npm run test:contract` | Pact Consumer (`5/5`), Provider (`7/7` interacciones), Schema (`3/3`), Breaking Change (`1/1`) | **PASS** (100%) |
| `npm run test:ui` | Playwright (`6` Desktop + `2` Mobile Chrome) | **PASS** (`8/8`, `5.1 s`) |
| `npm run test:resilience` | Caída, timeout y recuperación (`RES-01..03`) | **PASS** (`3/3`, `890 ms`) |
| `k6 run performance/smoke.js` | 1 VU, 1 min (56 iter., 337 reqs) | **PASS** (`0.00%` error, GET p95 `17.99ms`, POST p95 `63.16ms`) |
| `k6 run performance/load.js` | Hasta 20 VUs, 5 min (4,601 iter., 23,006 reqs) | **PASS** (`0.00% 5xx`, GET p95 `17.23ms`, POST p95 `34.71ms`) |
| `k6 run performance/stress.js` | Hasta 50 VUs, 8 min (13,831 iter., 69,156 reqs) | **PASS** (`0.00% 5xx`, GET p95 `16.27ms`, POST p95 `31.32ms`) |
| `k6 run performance/spike.js` | Pico 40 VUs, 3m 30s (4,448 iter., 22,241 reqs) | **PASS** (`0.00% 5xx`, GET p95 `16.73ms`, POST p95 `29.87ms`) |
| GitHub Actions `Run #1` (`48233485242`) | Pipeline completo + Render Deploy + Smoke | **PASS** (`3m 10s`, 3 artifacts) |
| GitHub Actions `Run #2` (`48233994506`) | Quality Gate ante fallo controlado | **FAIL esperado** (`Integration` failed → `UI`/`k6`/`Deploy` `skipped`) |

## 4. Hallazgos Técnicos y Brechas Documentadas
1. **Ventana TOCTOU y ausencia de `Idempotency-Key` en `Booking API`:** Aunque en nodo único Node.js `Inventory API` evita doble asignación (`[201, 409]`), un entorno multi-réplica o reintentos de red requieren bloqueos distribuidos e idempotencia explícita.
2. **Catálogo finito en memoria (2 habitaciones disponibles):** Agotado tras 2 reservas (`R101`, `R102`), explicando los `409 ROOM_UNAVAILABLE` medidos en Load/Stress/Spike frente a `0.00%` de errores `5xx`.
3. **Observabilidad volátil y timeout por defecto:** El endpoint `/api/metrics` vive en memoria (ventana 1,000 muestras) y `INVENTORY_TIMEOUT_MS` es `0` por defecto para no alterar la app base; en producción debe migrarse a Prometheus/OpenTelemetry y timeout obligatorio.

## 5. Checklist de Revisión Humana
- [x] Código fuente de negocio preservado sin modificaciones funcionales no autorizadas.
- [x] Reset de pruebas bloqueado automáticamente en producción (`403 FORBIDDEN_IN_PRODUCTION` verificado en Render).
- [x] Ninguna credencial o secreto expuesto en YAML, código o logs.
- [x] Evidencias 100% reales y reproducibles mediante `README.md`.
