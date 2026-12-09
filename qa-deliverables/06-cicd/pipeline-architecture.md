# Arquitectura del Pipeline CI/CD y Quality Gates — Reserva360

## 1. Flujo Declarativo ([cicd.yml](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/.github/workflows/cicd.yml))

```text
Git Event (PR / push main / workflow_dispatch)
   │
   ▼
[1. build-and-validate]  (npm ci + validate:syntax + tsc --noEmit)
   │
   ├───► [2a. integration-tests]  (npm run test:integration)
   ├───► [2b. contract-tests]     (Pact consumer + provider + schema + breaking-change)
   └───► [2c. resilience-tests]   (npm run test:resilience)
           │
           ▼ (needs: los 3 anteriores)
[3. ui-tests]  (Playwright Chromium Desktop + Mobile Chrome + upload playwright-report)
           │
           ▼
[4. performance-smoke]  (Reserva360 + k6 smoke.js + Quality Gate thresholds + logs)
           │
           ▼ (solo push a main)
[5. deploy]  (RENDER_DEPLOY_HOOK + Post-Deploy Smoke a RENDER_APP_URL/api/health)
```

## 2. Política de Quality Gates y Ejecución Selectiva de Rendimiento
- **En cada Pull Request y Push a `main`:** Se ejecutan todas las etapas funcionales (`build-and-validate`, `integration-tests`, `contract-tests`, `resilience-tests`, `ui-tests`) y **`performance-smoke`** (1 VU, 1 minuto), fallando el workflow ante cualquier aserción rota o violación de threshold en k6.
- **Cargas extensas (`load`, `stress`, `spike`, `soak`):** No se ejecutan dentro de cada PR para mantener feedback rápido y evitar cargas destructivas; se ejecutan bajo demanda/local contra ambiente dedicado.
- **Despliegue seguro en Render:** `autoDeploy: false` en [render.yaml](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/render.yaml); solo se dispara vía `RENDER_DEPLOY_HOOK` cuando `push` va a `main` y todos los Quality Gates previos pasaron, seguido de verificación post-deploy sobre `RENDER_APP_URL/api/health`.

## 3. Evidencias Reales Verificadas en GitHub Actions y Render
1. **Ejecución Exitosa — Run `#1` (`48233485242`, commit `ec26c12` en `main`, `3m 10s`):**
   - URL: `https://github.com/JesusJaldin2002/reserva360-qa-proyecto-final/actions/runs/48233485242`
   - Jobs: `Build & Syntax Validation` (`8s`) → en paralelo `Integration Tests` (`18s`), `Contract Tests` (`16s`), `Resilience Tests` (`12s`) → `UI E2E Tests` (`44s`) → `Performance Smoke Quality Gate` (`1m 14s`) → `Deploy to Render & Post-Deploy Smoke` (`34s`).
   - Artefactos generados: `playwright-report` (`200,228 B`), `k6-smoke-evidence` (`11,065 B`), `pact-contracts` (`1,061 B`).
   - Producción Render verificada: `https://reserva360-qa-proyecto-final.onrender.com/api/health` → `200 {"service":"reserva360-gateway","status":"UP"}`; `POST /api/admin/reset` → `403 FORBIDDEN_IN_PRODUCTION`.
2. **Experimento de Bloqueo por Quality Gate — Run `#2` (`48233994506`, commit `66350e3` en rama temporal `qa-gate-verify/demo-fail`, `43s`):**
   - URL: `https://github.com/JesusJaldin2002/reserva360-qa-proyecto-final/actions/runs/48233994506`
   - Resultado: `Build & Syntax Validation` (`23s`) pasó; `Integration Tests` falló (`exit code 1`) por la aserción controlada; `UI E2E Tests`, `Performance Smoke Quality Gate` y `Deploy to Render` quedaron bloqueados automáticamente en estado **`skipped`**, protegiendo `main` y Render. *(La rama temporal fue eliminada posteriormente manteniendo `main` limpio).*

## 4. Secretos y Variables Requeridos (Solo Nombres)
- **Secret:** `RENDER_DEPLOY_HOOK`
- **Variable:** `RENDER_APP_URL`
- **Permisos:** `contents: read` (principio de mínimo privilegio).
