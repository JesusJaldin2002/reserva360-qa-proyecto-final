# Estrategia Integral de Calidad y Pruebas (Test Strategy) — Reserva360

## 1. Propósito, Contexto y Objetivos de Calidad
El presente documento define la estrategia integral de aseguramiento de calidad para **Reserva360**, una plataforma web distribuida de reservas hoteleras compuesta por **Frontend + Gateway (`:3000`)**, **Inventory API (`:4001`)** y **Booking API (`:4002`)**.

Siguiendo el enfoque de **Quality Engineering (QE)** (prevención temprana + automatización multicapa + observabilidad + Quality Gates en CI/CD), el objetivo es demostrar que los flujos críticos de negocio, los contratos entre microservicios, la interfaz web, la tolerancia a fallos y el rendimiento bajo carga cumplen criterios objetivos y verificables antes de cualquier liberación.

## 2. Alcance y Elementos Fuera de Alcance

### 2.1 Dentro del Alcance (`In-Scope`)
- Validación de reglas de negocio y consistencia de reservas entre `Booking API` e `Inventory API`.
- Verificación contractual consumidor–proveedor (`BookingAPI` → `InventoryAPI`) mediante Pact JS y validación de esquemas.
- Flujos críticos de usuario End-to-End en navegador web (`Chromium` escritorio y móvil).
- Pruebas de rendimiento bajo carga progresiva, estrés y picos con Grafana k6, más observabilidad mediante logs JSON y `/api/metrics`.
- Pruebas acotadas de resiliencia (dependencia caída, timeout y recuperación).
- Automatización completa del pipeline CI/CD en GitHub Actions con bloqueo ante incumplimiento de Quality Gates y despliegue controlado a Render.

### 2.2 Fuera de Alcance (`Out-of-Scope`)
- Módulos no implementados en la aplicación base: autenticación de usuarios, pasarela de pagos reales, cancelaciones/reembolsos y base de datos relacional persistente.
- Pruebas de penetración ofensivas (pentesting) o pruebas de carga destructivas contra entornos productivos compartidos.
- Reclamación de cumplimiento normativo formal (ej. certificación ISO 25010 / ISO 29119); dichos estándares se utilizan únicamente como referencia conceptual.

## 3. Arquitectura y Flujos Críticos Bajo Prueba
```text
[ Navegador / k6 / Playwright ]
              │
              ▼
+-----------------------------+
|  Frontend + Gateway (:3000) |  --> /api/health, /api/metrics, /api/inventory/*, /api/bookings/*
+------+---------------+------+
       │               │
       ▼               ▼
+-------------+   +-----------------------------+
| Inventory   |◄──| Booking API (:4002)         |
| API (:4001) |   | 1) Valida entrada (400)     |
| R101, R102, |   | 2) GET /rooms/:id/avail.    |
| R103        |   | 3) POST /rooms/:id/reserve  |
+-------------+   +-----------------------------+
```
**Flujo crítico principal:** Consulta de habitaciones disponibles (`GET /api/inventory/rooms`) → selección de habitación disponible → solicitud de reserva (`POST /api/bookings/bookings`) → verificación y bloqueo en inventario → registro de reserva `CONFIRMED` y actualización inmediata de disponibilidad en UI.

## 4. Registro y Priorización de Riesgos (Risk-Based Testing)

La prioridad de pruebas se evalúa con la matriz $\text{Nivel de Riesgo} = \text{Probabilidad} \times \text{Impacto}$ (escala 1–5):

| ID | Riesgo y Modo de Fallo | Prob. (1-5) | Imp. (1-5) | Score | Prioridad | Estrategia de Mitigación y Verificación |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **R1** | **Doble reserva / condición de carrera TOCTOU** entre `GET /availability` y `POST /reserve` cuando dos clientes reservan la misma habitación simultáneamente. | 4 | 5 | **20** | **Crítica** | Prueba de integración concurrente (`INT-06` con `Promise.all`) validando que solo 1 solicitud obtenga `201` y la otra `409`. |
| **R2** | **Confirmación indebida o inconsistencia de inventario** si `Booking API` confirma pese a rechazo (`404`/`409`) o si el inventario no queda bloqueado. | 4 | 5 | **20** | **Crítica** | Pruebas de integración (`INT-01`, `INT-02`, `INT-03`) verificando código HTTP y efectos secundarios reales en `Inventory API`. |
| **R3** | **Ruptura silenciosa de contrato** entre `BookingAPI` (consumidor) e `InventoryAPI` (proveedor) al cambiar nombres de campos o códigos de error. | 4 | 4 | **16** | **Alta** | Suite Pact Consumer–Provider (`CON-01..06`), validación JSON Schema y test de *breaking change* ejecutados en cada PR/push. |
| **R4** | **Validación deficiente de datos o evasión de validación UI** permitiendo noches inválidas (`0`, `31`, `1.5`), huésped vacío o invocaciones innecesarias a Inventario. | 4 | 3 | **12** | **Alta** | `INT-04` (verificando `inventory metrics.requestCount === 0`) y `UI-04` (validación HTML5 + error backend en `#message`). |
| **R5** | **Caída o lentitud de `Inventory API`** provocando bloqueos indefinidos, errores `500` no controlados o reservas en estado inconsistente. | 3 | 5 | **15** | **Alta** | `INT-05` + suite de resiliencia (`RES-01` caída `503`, `RES-02` timeout acotado, `RES-03` recuperación) sin alterar `/api/health` del gateway. |
| **R6** | **Degradación de latencia o saturación bajo concurrencia** (p95 elevado o errores `5xx` ante picos de reservas). | 3 | 4 | **12** | **Alta** | Suite **Grafana k6** con 4 perfiles (`smoke`, `load`, `stress`, `spike`) + thresholds diferenciados GET (`<800ms`) vs POST (`<1500ms`) + logs JSON y `/api/metrics`. |
| **R7** | **Regresiones visuales/funcionales en UI** (habitación no disponible seleccionable, listado no actualizado tras confirmar). | 3 | 3 | **9** | **Media** | Suite **Playwright E2E** con POM + Custom Fixtures (`UI-01..05`) en escritorio y móvil + reporte HTML/trazas en CI. |

## 5. Enfoque por Nivel de Prueba (Pirámide de Testing + Shift Left / Shift Right)

| Nivel | Qué se Valida | Por qué en este Nivel y no en Otro | Herramienta | Criterio de Aceptación |
| :--- | :--- | :--- | :--- | :--- |
| **Integración (APIs reales)** | Flujo real `Booking API` ↔ `Inventory API` y `Gateway`: validación temprana sin llamar inventario, propagación de errores `404`/`409`/`503`, consistencia y concurrencia. | Valida la colaboración real de procesos HTTP y efectos secundarios en memoria con ejecución en milisegundos, sin costo de navegador. | `node:test` + `fetch` + harness aislado por puertos efímeros | 100% de escenarios (`INT-01..07`) en `PASS`. |
| **Contrato (Consumer–Provider)** | Acuerdo de interfaz entre `BookingAPI` e `InventoryAPI` (`GET /rooms/:id/availability` y `POST /rooms/:id/reserve`: métodos, rutas, códigos `200`/`404`/`409`, estructura JSON). | Permite verificar compatibilidad independiente de despliegues y detectar *breaking changes* antes de integrar, sin levantar todo el sistema E2E. | `@pact-foundation/pact` (`PactV3` + `Verifier`) + JSON Schema | 6 interacciones Pact + verificación de proveedor + prueba de ruptura en `PASS`. |
| **UI / E2E (Navegador)** | Experiencia completa de usuario: carga de tarjetas, bloqueo de `R103`, envío de formulario, mensajes de validación, actualización de disponibilidad y listado. | Confirma el acoplamiento real DOM + JS + Gateway + APIs desde la perspectiva del usuario final sin duplicar permutaciones de datos ya probadas en API. | `@playwright/test` (TS) con POM (`BookingPage`) y Fixtures | 100% de escenarios (`UI-01..05`) en `PASS` en `chromium` y `mobile-chrome`. |
| **Rendimiento y Observabilidad** | Comportamiento temporal, percentiles (`p95`), throughput (`req/s`), tasa de errores y correlación por `requestId` en 4 perfiles de carga. | Mide requisitos no funcionales (SLIs/SLOs) y capacidad ante concurrencia que las pruebas funcionales unitarias/E2E no detectan. | **Grafana k6** + middleware JSON + `/api/metrics` | `server_errors_5xx < 1%`, `p95 GET < 800ms`, `p95 POST < 1500ms`, `checks > 99%`. |
| **Resiliencia** | Tolerancia a caída de dependencia, timeout acotado y recuperación tras reinicio de servicio. | Garantiza degradación elegante (*Shift Right* / *Chaos controlado*) sin corromper reservas ni colgar clientes. | `node:test` + stub HTTP lento + restart controlado | 100% escenarios (`RES-01..03`) en `PASS`. |

## 6. Ambientes, Datos de Prueba y Estrategia de Aislamiento
- **Ambiente Local y CI (`ubuntu-latest`):** Node.js `22+`, servicios levantados en puertos efímeros (Integración/Contrato/Resiliencia) o `127.0.0.1:3000/4001/4002` (UI E2E y k6).
- **Ambiente Demo / Staging (Render):** Servicio Web Node (`autoDeploy: false`, `NODE_ENV=production`, `ENABLE_TEST_RESET=false`) protegido tras aprobación del pipeline en `main`.
- **Datos sintéticos y aislamiento:**
  - Catálogo inicial fijo: `R101` (Suite Andina, disponible), `R102` (Habitación Ejecutiva, disponible), `R103` (Habitación Familiar, no disponible).
  - **Integración / Resiliencia:** Cada suite usa puertos efímeros (`port: 0`) y `beforeEach` ejecutando `POST /api/admin/reset?resetMetrics=true`.
  - **Contract (Pact):** `stateHandlers` invocan `POST /admin/reset` y preparan `R102` ocupada antes de cada interacción verificada.
  - **UI E2E:** `workers: 1` y custom fixture `bookingPage` ejecutando `POST /api/admin/reset?resetMetrics=true` previo a cada test.
  - **k6:** `setup()` reinicia estado y métricas. En `smoke.js` (1 VU secuencial) se resetea por iteración para probar `201` continuos; en `load`/`stress`/`spike` (multi-VU) se respeta el catálogo finito de 2 habitaciones contabilizando explícitamente `201 CONFIRMED` vs `409 ROOM_UNAVAILABLE` vs `5xx`.

## 7. Criterios de Entrada, Salida, Suspensión y Reanudación
- **Criterios de Entrada:** Código compilable/sintaxis válida (`npm run validate:syntax`), dependencias bloqueadas en `package-lock.json`, `/api/health` y `/health` respondiendo `200 UP`, y datos iniciales restablecidos.
- **Criterios de Salida:** 100% de pruebas de Integración (`≥5`), Contrato (`≥5`), UI (`≥5`) y Resiliencia en `PASS`; los 4 escenarios k6 ejecutados con métricas GET/POST documentadas; `FINAL-REVIEW.md` sin hallazgos Críticos/Altos abiertos; pipeline CI/CD en verde en `main`.
- **Criterios de Suspensión:** Caída persistente del entorno local/runner, corrupción no recuperable del proceso bajo prueba, o fallo en `build-and-validate` que impida arrancar los servicios (*fail-fast*).
- **Criterios de Reanudación:** Corrección del defecto bloqueante o restauración del ambiente, limpieza de estado (`POST /api/admin/reset`), y re-ejecución completa del Quality Gate afectado.

## 8. Quality Gates y Métricas de Calidad

| Gate | Etapa en CI/CD | Condición de Bloqueo (Fail Criteria) |
| :--- | :--- | :--- |
| **QG-1** | `build-and-validate` | Error de sintaxis Node.js, fallo de compilación TypeScript (`tsc --noEmit`) o fallo en `npm ci`. |
| **QG-2** | `integration-tests` ∥ `contract-tests` ∥ `resilience-tests` | Cualquier fallo (`exit code != 0`) en pruebas de integración, contrato Pact/Schema/breaking-change o resiliencia. |
| **QG-3** | `ui-tests` | Cualquier fallo en los flujos E2E críticos de Playwright. |
| **QG-4** | `performance-smoke` | Incumplimiento de thresholds k6 (`http_req_failed >= 1%`, `p95 GET >= 800ms`, `p95 POST >= 1500ms`, `checks <= 99%`). |
| **QG-5** | `deploy` (solo `push` a `main`) | Se omite (`skipped`) automáticamente si `QG-1`..`QG-4` fallan o si el evento es un `pull_request`; falla si el smoke test post-deploy en Render no responde `200 UP`. |

**Métricas monitoreadas:** Tasa de aprobación por nivel, cobertura de riesgos críticos (`R1`–`R7`), duración total del pipeline, latencia `p50`/`p90`/`p95` diferenciada (`GET` vs `POST`), throughput (`req/s`), tasa de errores `5xx` vs conflictos funcionales `409` y muestras en `/api/metrics`.
