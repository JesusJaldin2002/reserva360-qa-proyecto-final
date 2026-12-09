# Matriz de Pruebas de Resiliencia — Reserva360

## 1. Alcance y Límites de Seguridad
Las pruebas en [resilience.test.js](file:///t:/Maestria/7.%20QA%20Automation%20y%20Estrategias%20de%20Testing%20Modernas/Semana4/reserva360-qa-final/tests/resilience/resilience.test.js) validan la tolerancia a fallos de forma **acotada, determinística y segura** exclusivamente sobre instancias locales efímeras (nunca contra producción ni servicios externos).

## 2. Escenarios de Inyección de Fallos y Recuperación

| ID | Modo de Fallo | Hipótesis y Alcance | Comportamiento Esperado y Señal Observable | Verificación Post-Fallo (Recuperación) |
| :--- | :--- | :--- | :--- | :--- |
| **RES-01** | Indisponibilidad total de `Inventory API` | Se detiene el proceso `Inventory API` durante la ejecución de `POST /api/bookings/bookings` vía Gateway. | Gateway y Booking API responden `503 INVENTORY_SERVICE_UNAVAILABLE` sin registrar reserva confirmada; `/api/health` del Gateway sigue respondiendo `200 UP`. | Al reiniciar `Inventory API` en su puerto original, una nueva reserva sobre `R101` responde `201 CONFIRMED`. |
| **RES-02** | Latencia extrema / Timeout hacia dependencia | Un stub lento responde en `500 ms` mientras `Booking API` opera con `INVENTORY_TIMEOUT_MS=100`. | `Booking API` aborta la espera mediante `AbortSignal.timeout(100)` en menos de `400 ms` y responde `503 INVENTORY_SERVICE_UNAVAILABLE`. | Liberación limpia de conexiones y servidor sin bloqueo del Event Loop. |
| **RES-03** | Consistencia tras ciclo de fallo | Tras provocar el timeout en `RES-02`, el stack principal continúa operando con datos limpios. | `POST /bookings` sobre `R102` confirma normalmente (`201 CONFIRMED`). | Confirma ausencia de degradación residual en memoria o sockets. |

## 3. Brechas de Resiliencia Documentadas (SUT Base)
- **Timeout por defecto desactivado (`0`):** En producción se recomienda fijar `INVENTORY_TIMEOUT_MS` (ej. `2000–3000 ms`) para evitar agotamiento de conexiones ante degradaciones lentas.
- **Ausencia de Idempotency-Key:** No implementar reintentos ciegos en operaciones `POST /bookings` mientras no exista clave de idempotencia, ya que reintentar tras un timeout ambiguo podría duplicar reservas sobre habitaciones distintas o generar inconsistencia.
- **Sin Circuit Breaker:** La aplicación no abre circuito ante fallos repetidos de Inventario; en una evolución productiva se recomienda incorporar patrón *Circuit Breaker* + *Idempotency-Key* persistente.
