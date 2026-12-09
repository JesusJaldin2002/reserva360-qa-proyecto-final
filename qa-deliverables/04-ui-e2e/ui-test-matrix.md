# Matriz de Pruebas UI / E2E con Playwright — Reserva360

## 1. Arquitectura de Automatización
- **Framework:** Playwright (`@playwright/test`) con TypeScript ([playwright.config.ts](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/playwright.config.ts)).
- **Page Object Model:** [BookingPage.ts](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/ui/pages/BookingPage.ts) encapsula selectores accesibles (`getByLabel`, `getByRole`) y locators estables por ID/clase sin XPath ni esperas fijas (`waitForTimeout`).
- **Aislamiento con Fixtures:** [testFixtures.ts](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/ui/fixtures/testFixtures.ts) ejecuta `POST /api/admin/reset?resetMetrics=true` antes de cada test e inyecta una instancia limpia de `BookingPage`.
- **Proyectos configurados:** `chromium` (Desktop Chrome, todos los escenarios) y `mobile-chrome` (Pixel 5, escenarios `@mobile`).

## 2. Matriz de Escenarios UI ([booking.spec.ts](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/ui/booking.spec.ts))

| ID | Tags | Flujo de Usuario | Aserciones Clave |
| :--- | :--- | :--- | :--- |
| **UI-01** | `@desktop @mobile @smoke` | Carga inicial y visualización de habitaciones | Heading visible, `#system-status` = `"Servicios operativos"`, 3 tarjetas (`R101` y `R102` `Disponible`, `R103` `No disponible`), opciones `R101`/`R102` en selector. |
| **UI-02** | `@desktop` | Habitación no disponible no seleccionable | Tarjeta `R103` muestra `No disponible` y `#roomId option[value="R103"]` tiene conteo `0`. |
| **UI-03** | `@desktop @mobile @critical` | Reserva válida completa y confirmación | Llena `"Ana Pérez"`, `"R101"`, `"2"` noches, envía y valida `role="status"` = `"Reserva B0001 confirmada correctamente."`. |
| **UI-04** | `@desktop` | Solicitud inválida o incompleta | (1) Envío vacío activa validación nativa HTML5 (`checkValidity() === false`, `validationMessage` no vacío, sin crear reserva). (2) Espacios `"   "` disparan rechazo backend en `#message` (`"customerName, roomId y nights (1-30) son obligatorios"`). |
| **UI-05** | `@desktop @critical` | Actualización post-reserva en catálogo y listado | Tras reservar `R101`, su tarjeta cambia a `No disponible`, desaparece de `#roomId` y aparece en `#booking-list` (`B0001 · Carlos Mendoza · R101 · 3 noches · CONFIRMED`). |
| **UI-06** | `@desktop` | Persistencia tras recarga (`page.reload()`) | Tras confirmar `R101` y recargar `/`, `R101` se mantiene `No disponible` y `B0001` permanece en el listado. |

## 3. Comando de Ejecución y Reportes
```bash
npm run test:ui
npx playwright show-report
```
