# Matriz de Trazabilidad — Proyecto Final Reserva360

| Req ID | Riesgo | Nivel de Prueba | Skill / Área | Archivo / Artefacto | Evidencia Verificada | Estado |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **REQ-STR-01** | Todos (`R1`–`R7`) | Estrategia | `qa-test-strategy` | `qa-deliverables/01-strategy/test-strategy.md` | Matriz de 7 riesgos, pirámide, entrada/salida, 5 Quality Gates | **PASS** |
| **REQ-INT-01..06** | R1, R2, R3, R4, R5 | Integración | `qa-integration-testing` | `tests/integration/booking-inventory.integration.test.js` | `7/7 PASS` (`782 ms` local; `18s` en GitHub Actions Run `#1`) | **PASS** |
| **REQ-CON-01..05** | R3 | Contrato (Pact) | `qa-contract-testing` | `tests/contract/{consumer,provider,schema-contract,breaking-change}.test.js` | Consumer `5/5 PASS`, Provider `7/7` interacciones `PASS`, Schema `3/3 PASS`, Breaking-change `1/1 PASS`; artifact `pact-contracts` en CI | **PASS** |
| **REQ-UI-01..05** | R4, R7 | UI / E2E | `qa-ui-e2e-playwright` | `tests/ui/booking.spec.ts`, `pages/BookingPage.ts`, `fixtures/testFixtures.ts` | `8/8 PASS` (`5.1 s` local; `44s` en GitHub Actions Run `#1`) + artifact `playwright-report` | **PASS** |
| **REQ-PRF-01** | R6 | Rendimiento k6 | `qa-performance-k6` | `performance/{common,smoke,load,stress,spike,soak}.js`, `05-performance/*.json` | 4 escenarios (`Smoke` 56 it., `Load` 4,601 it., `Stress` 13,831 it., `Spike` 4,448 it.) `100%` checks, `0.00% 5xx`, GET/POST `p95 < 65ms` + `k6-smoke-evidence` en CI | **PASS** |
| **REQ-RES-01** | R5 | Resiliencia | `qa-resilience-testing` | `tests/resilience/resilience.test.js` | `3/3 PASS` (`890 ms` local; `12s` en GitHub Actions Run `#1`) | **PASS** |
| **REQ-CICD-01** | R1–R7 | CI/CD & Gates | `qa-cicd-pipeline` | `.github/workflows/cicd.yml`, `render.yaml`, `06-cicd/pipeline-architecture.md` | Run `#1` (`48233485242`) **Success** (`3m 10s`) + Deploy Render `200 UP` (`403` en reset prod) + Run `#2` (`48233994506`) **Failure** bloqueando UI/k6/Deploy | **PASS** |
