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

## 3. Secretos y Variables Requeridos (Solo Nombres)
- **Secret:** `RENDER_DEPLOY_HOOK`
- **Variable:** `RENDER_APP_URL`
- **Permisos:** `contents: read` (principio de mínimo privilegio).
