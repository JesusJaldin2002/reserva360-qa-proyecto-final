const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { startIsolatedStack, listen, closeServer } = require("../helpers/server-harness");
const { createApp: createBookingApp } = require("../../src/booking");

describe("Resilience & Fault Tolerance Suite (Bounded & Safe)", () => {
  let stack;

  before(async () => {
    stack = await startIsolatedStack();
  });

  beforeEach(async () => {
    await stack.resetAll();
  });

  after(async () => {
    await stack.closeAll();
  });

  it("RES-01: degradación controlada (503) ante caída de Inventory API y recuperación automática tras reinicio", async () => {
    // 1. Inyección acotada de fallo: detener Inventory API
    await stack.stopInventory();

    const failRes = await fetch(`${stack.gatewayUrl}/api/bookings/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Prueba Resiliencia", roomId: "R101", nights: 2 })
    });
    assert.equal(failRes.status, 503);
    const failBody = await failRes.json();
    assert.equal(failBody.error.code, "INVENTORY_SERVICE_UNAVAILABLE");

    // Verificar que Gateway /api/health sigue vivo (no confunde caída de dependencia con caída total del gateway)
    const gwHealth = await fetch(`${stack.gatewayUrl}/api/health`);
    assert.equal(gwHealth.status, 200);

    // 2. Recuperación: restaurar Inventory API en el mismo puerto
    await stack.restartInventory();

    // 3. Verificación post-recuperación: nueva reserva se procesa con éxito
    const recoverRes = await fetch(`${stack.gatewayUrl}/api/bookings/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Post Recuperación", roomId: "R101", nights: 2 })
    });
    assert.equal(recoverRes.status, 201);
    const recoverBody = await recoverRes.json();
    assert.equal(recoverBody.data.status, "CONFIRMED");
    assert.equal(recoverBody.data.roomId, "R101");
  });

  it("RES-02: timeout acotado (INVENTORY_TIMEOUT_MS=100) evita bloqueo indefinido ante dependencia lenta", async () => {
    // Servidor simulado lento (responde en 500 ms)
    const slowInventory = http.createServer((_req, res) => {
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ roomId: "R101", available: true }));
        }
      }, 500);
    });

    await new Promise(resolve => slowInventory.listen(0, "127.0.0.1", resolve));
    const slowUrl = `http://127.0.0.1:${slowInventory.address().port}`;
    const boundedBooking = await listen(
      createBookingApp({ inventoryUrl: slowUrl, timeoutMs: 100 }),
      0
    );

    try {
      const start = Date.now();
      const res = await fetch(`${boundedBooking.url}/bookings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName: "Timeout Test", roomId: "R101", nights: 1 })
      });
      const elapsed = Date.now() - start;

      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");
      assert.ok(elapsed < 400, `Se esperaba aborto rápido (<400ms), tardó ${elapsed}ms`);
    } finally {
      await closeServer(boundedBooking.server);
      await closeServer(slowInventory);
    }
  });

  it("RES-03: recuperación de inventario consistente después de fallo y limpieza", async () => {
    // Asegurar que R101 quedó intacto tras RES-02 y responde 201 normalmente
    const res = await fetch(`${stack.bookingUrl}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Verificación Final", roomId: "R102", nights: 3 })
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.status, "CONFIRMED");
    assert.equal(body.data.roomId, "R102");
  });
});
