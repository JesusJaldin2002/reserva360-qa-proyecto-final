# PROYECTO FINAL – SEMANA 8: Estrategia integral de aseguramiento de calidad para Reserva360

Módulo: QA Automation y Estrategias de Testing Modernas

## 1. Contexto del proyecto

Reserva360 es una aplicación web para consultar disponibilidad de habitaciones y registrar reservas hoteleras. La solución proporcionada incluye una interfaz de usuario y dos servicios REST independientes: **Inventory API**, responsable de habitaciones y disponibilidad, y **Booking API**, responsable de registrar reservas. Booking API se comunica con Inventory API para verificar y actualizar la disponibilidad antes de confirmar una reserva.

El equipo recibirá el código fuente de una aplicación funcional. El desarrollo de funcionalidades de negocio no es el objetivo principal del proyecto. El reto consiste en diseñar, automatizar y ejecutar una estrategia integral de calidad que permita evaluar el comportamiento de la solución en distintos niveles.

## 2. Objetivo general

Diseñar e implementar una estrategia de aseguramiento de calidad para una aplicación distribuida, aplicando pruebas de integración, pruebas de contrato, pruebas de interfaz de usuario, pruebas de rendimiento y automatización de un pipeline CI/CD con criterios de aceptación verificables.

## 3. Objetivos específicos

- Identificar riesgos funcionales, técnicos y de rendimiento de Reserva360.
- Definir alcance, niveles de prueba, herramientas, datos, ambientes y criterios de entrada/salida.
- Validar la interacción entre Booking API e Inventory API mediante pruebas de integración.
- Verificar la compatibilidad de las interfaces entre servicios mediante pruebas de contrato.
- Automatizar los flujos críticos de usuario mediante pruebas UI.
- Evaluar el comportamiento del sistema bajo carga con k6 e interpretar métricas y thresholds.
- Construir un pipeline CI/CD que ejecute controles de calidad y bloquee la entrega cuando no se cumplan los Quality Gates.

## 4. Arquitectura y alcance funcional

| Componente | Responsabilidad | Puerto local |
|---|---|---|
| Frontend + Gateway | Interfaz web y enrutamiento de solicitudes del navegador | 3000 |
| Inventory API | Consulta habitaciones, disponibilidad y reserva una habitación | 4001 |
| Booking API | Valida y registra reservas; consume Inventory API | 4002 |

Flujo principal: el usuario consulta habitaciones en la interfaz; al confirmar una reserva, el frontend llama a Booking API; Booking API valida los datos, consulta la disponibilidad en Inventory API y solicita la reserva de la habitación. Si el inventario confirma la operación, Booking API registra la reserva.

Datos iniciales: R101 y R102 disponibles; R103 no disponible. Los datos se mantienen en memoria y se restablecen al reiniciar la aplicación.

## 5. Actividades y entregables obligatorios

### 5.1 Test Strategy
- Descripción del sistema, arquitectura, alcance y elementos fuera de alcance.
- Análisis de riesgos priorizados (mínimo 5), con probabilidad, impacto, mitigación y nivel de prioridad.
- Enfoque por nivel: integración, contrato, UI y rendimiento; justificar qué se prueba en cada nivel.
- Herramientas seleccionadas y justificación técnica.
- Ambientes, configuración, datos de prueba y estrategia de aislamiento/restablecimiento de datos.
- Criterios de entrada, salida, suspensión y reanudación.
- Quality Gates propuestos y métricas de calidad.

### 5.2 Pruebas de integración – mínimo 5
1. Reserva exitosa: Booking API consulta inventario y confirma una habitación disponible.
2. Habitación no disponible: la reserva se rechaza y se conserva el error funcional esperado.
3. Habitación inexistente: se propaga el resultado de no encontrado de forma controlada.
4. Datos inválidos: Booking API rechaza la solicitud sin invocar innecesariamente el flujo de inventario.
5. Fallo de Inventory API: Booking API responde de forma controlada y no crea una reserva confirmada.
- Extra valorado: caso adicional de concurrencia o doble intento de reserva, verificando que no se creen reservas inconsistentes.

### 5.3 Pruebas de contrato – mínimo 5
Entre Booking API (consumidor) e Inventory API (proveedor) utilizando Pact, OpenAPI/JSON Schema u otra herramienta justificada (método, ruta, parámetros, request/response, códigos HTTP y campos obligatorios):
1. Contrato de consulta de disponibilidad exitosa (200).
2. Contrato de habitación inexistente (404 y estructura de error).
3. Contrato de habitación no disponible o conflicto al reservar (409).
4. Contrato de solicitud de reserva de inventario exitosa (200).
5. Contrato de respuesta de error del proveedor y su estructura estable.
- Deben ejecutarse como parte del pipeline.

### 5.4 Pruebas UI – mínimo 5
End-to-end sobre la interfaz web (Playwright, Cypress o Selenium):
1. La pantalla carga y presenta las habitaciones disponibles.
2. La habitación no disponible no puede seleccionarse para una nueva reserva.
3. Un usuario completa una reserva válida y recibe confirmación.
4. Una solicitud inválida o incompleta muestra validación comprensible.
5. Después de confirmar una reserva, la habitación deja de aparecer como disponible y la reserva se muestra en el listado.

### 5.5 Pruebas de rendimiento con k6
Al menos cuatro escenarios diferenciados:
- Smoke: 1 VU, 1 minuto.
- Load: Ramp-up hasta 20 VUs, 5–8 minutos.
- Stress: Incrementos hasta 40–60 VUs, 8–10 minutos.
- Spike o Soak: Pico a 40 VUs (3–5 min) o 10 VUs sostenidos (15 min).
- Thresholds iniciales: `http_req_failed < 1%`, `p95 GET < 800 ms`, `p95 reserva < 1500 ms`.
- Entregar scripts k6, resultados, resumen de métricas (`http_req_duration`, `http_req_failed`, `http_reqs`, `checks`, GET vs POST), análisis de cuellos de botella y recomendaciones.

### 5.6 Pipeline CI/CD
GitHub Actions en `pull_request` y `push` hacia `main`:
- Checkout del repositorio y configuración de Node.js.
- Instalación reproducible de dependencias y validación/build.
- Pruebas de integración, verificación de contratos y pruebas UI.
- Quality Gates (falla si una suite obligatoria falla o si no se cumplen los thresholds del smoke de rendimiento).
- Publicación de reportes y evidencias como artifacts.
- Despliegue opcional a un ambiente de demostración únicamente después de superar los controles.

## 6. Entregables finales y Rúbrica

- Repositorio Git con la aplicación base y todo el código de pruebas.
- Documento Test Strategy.
- Suites automatizadas de integración, contrato y UI.
- Scripts k6 y reporte de resultados con análisis.
- Workflow(s) CI/CD y evidencia de ejecuciones exitosas y fallidas.
- README con instrucciones reproducibles.
- Presentación o demostración técnica (defensa máx. 10 minutos).

| Criterio | Ponderación |
|---|---|
| Test Strategy y análisis de riesgos | 15% |
| Pruebas de integración | 15% |
| Pruebas de contrato | 15% |
| Pruebas UI | 15% |
| Rendimiento con k6 | 20% |
| Pipeline CI/CD y Quality Gates | 15% |
| Documentación y demostración | 5% |
| **TOTAL** | **100%** |
