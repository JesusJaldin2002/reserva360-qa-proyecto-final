# Reporte de Rendimiento con Grafana k6 y Observabilidad — Reserva360

## 1. Modelo de Carga, Supuestos y Objetivos (Thresholds)
Se diseñó e implementó la suite de rendimiento en `performance/` ([common.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/performance/common.js), [smoke.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/performance/smoke.js), [load.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/performance/load.js), [stress.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/performance/stress.js), [spike.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/performance/spike.js) y [soak.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/performance/soak.js)) ejecutada localmente sobre los tres microservicios activos (`Gateway :3000`, `Inventory :4001`, `Booking :4002`).

### Supuestos Declarados y Manejo del Inventario Finito en Memoria
1. **Naturaleza didáctica:** Reserva360 almacena únicamente **2 habitaciones disponibles** en memoria (`R101`, `R102`; `R103` no disponible). Al confirmar `2` reservas, cualquier solicitud posterior recibe `HTTP 409 ROOM_UNAVAILABLE`.
2. **Separación entre error funcional (`409`) y saturación/error de servidor (`5xx`):**
   - En **Smoke** (`1 VU` secuencial, 1 min), cada iteración invoca `POST /api/admin/reset` (etiquetado `{ type: "admin" }`) para validar creación real `201 CONFIRMED` en cada ciclo (`0%` fallos).
   - En **Load, Stress y Spike** (multi-VU concurrente), se configuró `http.expectedStatuses({ min: 200, max: 299 }, 409)` para que los conflictos esperados por agotamiento del inventario no se mezclen con errores reales (`5xx`, `400`, `404` o timeouts), manteniendo métricas personalizadas independientes: `bookings_confirmed_201`, `bookings_conflict_409`, `raw_non_2xx_rate` y `server_errors_5xx`.
3. **Thresholds (objetivos provisionales de laboratorio):**
   - `http_req_failed < 1%` y `server_errors_5xx < 1%`
   - `http_req_duration{type:read} p(95) < 800 ms` (consultas GET)
   - `http_req_duration{type:write} p(95) < 1500 ms` (`POST /api/bookings/bookings`)
   - `checks > 99%`

## 2. Resultados Reales Medidos por Escenario (k6 + Observabilidad)

| Escenario | Perfil (VUs / Duración) | Iteraciones | Total `http_reqs` | Throughput (`req/s`) | GET `p(95)` / Avg | POST `p(95)` / Avg | Max Latencia | `201` / `409` | `server_errors_5xx` | Checks | Estado |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Smoke** (`smoke.js`) | `1 VU` · `1m00s` | 56 | 337 | 5.60 req/s | **17.99 ms** (8.04 ms) | **63.16 ms** (28.08 ms) | 77.41 ms | 56 / 0 | **0.00%** | 100.00% | **PASS** |
| **Load** (`load.js`) | `0→10→20→0 VUs` · `5m00s` | 4,601 | 23,006 | 76.41 req/s | **17.23 ms** (6.91 ms) | **34.71 ms** (18.59 ms) | 124.61 ms | 2 / 4,599 | **0.00%** | 100.00% | **PASS** |
| **Stress** (`stress.js`) | `0→15→30→50→0 VUs` · `8m00s` | 13,831 | 69,156 | 143.85 req/s | **16.27 ms** (5.91 ms) | **31.32 ms** (15.48 ms) | 215.04 ms | 2 / 13,829 | **0.00%** | 100.00% | **PASS** |
| **Spike** (`spike.js`) | `5→40→5→0 VUs` · `3m30s` | 4,448 | 22,241 | 105.46 req/s | **16.73 ms** (6.15 ms) | **29.87 ms** (16.10 ms) | 52.63 ms | 2 / 4,446 | **0.00%** | 100.00% | **PASS** |

## 3. Reconciliación con Observabilidad del Servidor (`/api/metrics` y Logs JSON)

| Escenario | Gateway (`:3000/api/metrics`) | Booking API (`:4002/metrics`) | Inventory API (`:4001/metrics`) |
| :--- | :--- | :--- | :--- |
| **Smoke** | `req: 280`, `failed: 0`, `avg: 11.73 ms`, `p95: 33.98 ms` | *(activo)* | *(activo)* |
| **Load** | `req: 23,005`, `failed: 4,599`, `avg: 10.89 ms`, `p95: 27.79 ms` | `req: 9,202`, `failed: 4,599`, `avg: 5.80 ms`, `p95: 17.29 ms` | `req: 13,805`, `failed: 0`, `avg: 0.14 ms`, `p95: 0.18 ms` |
| **Stress** | `req: 69,155`, `failed: 13,829`, `avg: 9.50 ms`, `p95: 27.61 ms` | `req: 27,662`, `failed: 13,829`, `avg: 5.09 ms`, `p95: 16.46 ms` | `req: 41,495`, `failed: 0`, `avg: 0.10 ms`, `p95: 0.13 ms` |
| **Spike** | `req: 22,240`, `failed: 4,446`, `avg: 10.72 ms`, `p95: 27.73 ms` | `req: 8,896`, `failed: 4,446`, `avg: 5.61 ms`, `p95: 16.35 ms` | `req: 13,346`, `failed: 0`, `avg: 0.11 ms`, `p95: 0.13 ms` |

### Trazabilidad Real por `requestId` (Muestra de Logs JSON en Spike)
```json
{"timestamp":"2026-12-09T04:59:28.448Z","service":"inventory-api","requestId":"1796792368420-db06c799","method":"GET","path":"/rooms/R101/availability","statusCode":200,"durationMs":0.15}
{"timestamp":"2026-12-09T04:59:28.448Z","service":"booking-api","requestId":"1796792368420-db06c799","method":"POST","path":"/bookings","statusCode":409,"durationMs":14.19}
{"timestamp":"2026-12-09T04:59:28.448Z","service":"reserva360-gateway","requestId":"1796792368420-db06c799","method":"POST","path":"/api/bookings/bookings","statusCode":409,"durationMs":27.88}
```

## 4. Análisis Técnico de Cuellos de Botella y Recomendaciones
1. **Diferencia GET vs. POST:** El flujo `POST /api/bookings/bookings` presenta una latencia promedio `2.5x–3x` mayor que los endpoints `GET` (`15.48–28.08 ms` vs `5.91–8.04 ms`). La correlación de logs confirma que el tiempo no proviene del procesamiento de dominio en Inventory (`0.10–0.15 ms`), sino del doble salto HTTP síncrono (`Gateway → Booking → Inventory`) y serialización JSON entre procesos locales.
2. **Comportamiento del `max` en Stress (50 VUs):** Aunque `p95` se mantuvo estable (`16.27 ms` GET / `31.32 ms` POST) con `0.00%` de errores `5xx` a `143.85 req/s`, el pico máximo escaló de `77.41 ms` (Smoke) a `124.61 ms` (Load) y `215.04 ms` (Stress), evidenciando contención puntual en sockets locales / pausas breves del recolector de basura V8 al sostener 50 usuarios virtuales.
3. **Cortocircuito natural de `409` en `Booking API`:** Al agotarse `R101` y `R102` en los primeros instantes, `Booking API` rechazó `4,599` (Load), `13,829` (Stress) y `4,446` (Spike) peticiones en el paso `GET /availability` sin llamar `POST /reserve` (por eso `Inventory API` mantuvo `failedRequestCount: 0` en los 3 escenarios). Bajo una base de datos real donde el 100% de escrituras ejecuten `INSERT` + transacción SQL, el costo de `POST` aumentaría significativamente.
4. **Recomendaciones para evolución productiva:**
   - Reemplazar `fetch` sin pooling/keep-alive explícito por agentes HTTP persistentes (`undici` Pool) y añadir `INVENTORY_TIMEOUT_MS` en producción.
   - Incorporar base de datos transaccional con bloqueo atómico (`SELECT ... FOR UPDATE` o lock distribuido en Redis) para eliminar la ventana TOCTOU y soportar catálogos dinámicos en pruebas de carga.
   - Exportar métricas de `observability.js` en formato **Prometheus / OpenTelemetry** con persistencia en series temporales (Grafana) en lugar de ventana volátil en memoria de 1,000 muestras.
