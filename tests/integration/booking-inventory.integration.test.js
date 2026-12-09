const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { startIsolatedStack } = require("../helpers/server-harness");

describe("Booking API <-> Inventory API Integration Suite", () => {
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

  it("INT-01: reserva exitosa confirma booking y descuenta disponibilidad en Inventory API", async () => {
    const beforeAvail = await fetch(`${stack.inventoryUrl}/rooms/R101/availability`);
    assert.equal(beforeAvail.status, 200);
    assert.equal((await beforeAvail.json()).available, true);

    const res = await fetch(`${stack.bookingUrl}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Ana Pérez", roomId: "R101", nights: 2 })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.data.id, "B0001");
    assert.equal(body.data.customerName, "Ana Pérez");
    assert.equal(body.data.roomId, "R101");
    assert.equal(body.data.nights, 2);
    assert.equal(body.data.status, "CONFIRMED");

    // Efecto secundario en Inventory API: R101 pasa a available=false
    const afterAvail = await fetch(`${stack.inventoryUrl}/rooms/R101/availability`);
    assert.equal(afterAvail.status, 200);
    assert.equal((await afterAvail.json()).available, false);

    // Consistencia en listado de reservas
    const bookingsRes = await fetch(`${stack.bookingUrl}/bookings`);
    const bookingsBody = await bookingsRes.json();
    assert.equal(bookingsBody.data.length, 1);
    assert.equal(bookingsBody.data[0].id, "B0001");
  });

  it("INT-02: rechaza con 409 ROOM_UNAVAILABLE cuando la habitación no está disponible", async () => {
    const res = await fetch(`${stack.bookingUrl}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Carlos Ruiz", roomId: "R103", nights: 3 })
    });

    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.error.code, "ROOM_UNAVAILABLE");

    const bookingsRes = await fetch(`${stack.bookingUrl}/bookings`);
    const bookingsBody = await bookingsRes.json();
    assert.equal(bookingsBody.data.length, 0);

    const roomRes = await fetch(`${stack.inventoryUrl}/rooms/R103/availability`);
    assert.equal((await roomRes.json()).available, false);
  });

  it("INT-03: propaga 404 ROOM_NOT_FOUND cuando la habitación no existe en inventario", async () => {
    const res = await fetch(`${stack.bookingUrl}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Lucía Gómez", roomId: "R999", nights: 1 })
    });

    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.error.code, "ROOM_NOT_FOUND");

    const bookingsRes = await fetch(`${stack.bookingUrl}/bookings`);
    assert.equal((await bookingsRes.json()).data.length, 0);
  });

  it("INT-04: rechaza datos inválidos con 400 VALIDATION_ERROR sin invocar Inventory API", async () => {
    const invalidPayloads = [
      { customerName: "   ", roomId: "R101", nights: 2 },
      { customerName: "Ana", roomId: "R101", nights: 0 },
      { customerName: "Ana", roomId: "R101", nights: 31 },
      { customerName: "Ana", roomId: "R101", nights: 1.5 },
      { customerName: "Ana", nights: 2 }
    ];

    for (const payload of invalidPayloads) {
      const res = await fetch(`${stack.bookingUrl}/bookings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.error.code, "VALIDATION_ERROR");
    }

    // Verifica mediante métricas de Inventory API que no hubo llamadas innecesarias
    const invMetrics = await (await fetch(`${stack.inventoryUrl}/metrics`)).json();
    assert.equal(invMetrics.requestCount, 0);

    const bookingsRes = await fetch(`${stack.bookingUrl}/bookings`);
    assert.equal((await bookingsRes.json()).data.length, 0);
  });

  it("INT-05: fallo de Inventory API devuelve 503 controlado y no registra reserva", async () => {
    await stack.stopInventory();
    try {
      const res = await fetch(`${stack.bookingUrl}/bookings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName: "Mario Vera", roomId: "R101", nights: 2 })
      });

      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");

      const bookingsRes = await fetch(`${stack.bookingUrl}/bookings`);
      assert.equal((await bookingsRes.json()).data.length, 0);
    } finally {
      await stack.restartInventory();
    }
  });

  it("INT-06: concurrencia / doble intento simultáneo sobre R101 solo confirma 1 reserva", async () => {
    const [resA, resB] = await Promise.all([
      fetch(`${stack.bookingUrl}/bookings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName: "Huésped Uno", roomId: "R101", nights: 2 })
      }),
      fetch(`${stack.bookingUrl}/bookings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName: "Huésped Dos", roomId: "R101", nights: 2 })
      })
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const bookingsRes = await fetch(`${stack.bookingUrl}/bookings`);
    const bookings = (await bookingsRes.json()).data;
    assert.equal(bookings.length, 1);
    assert.equal(bookings[0].roomId, "R101");
    assert.equal(bookings[0].status, "CONFIRMED");

    const availRes = await fetch(`${stack.inventoryUrl}/rooms/R101/availability`);
    assert.equal((await availRes.json()).available, false);
  });

  it("INT-07: Gateway enruta correctamente salud, inventario, reservas y propaga x-request-id", async () => {
    const customReqId = "int-trace-gateway-001";
    const healthRes = await fetch(`${stack.gatewayUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal((await healthRes.json()).service, "reserva360-gateway");

    const roomsRes = await fetch(`${stack.gatewayUrl}/api/inventory/rooms`);
    assert.equal(roomsRes.status, 200);
    assert.equal((await roomsRes.json()).data.length, 3);

    const bookRes = await fetch(`${stack.gatewayUrl}/api/bookings/bookings`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-request-id": customReqId
      },
      body: JSON.stringify({ customerName: "Elena Soto", roomId: "R102", nights: 1 })
    });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.headers.get("x-request-id"), customReqId);
    assert.equal((await bookRes.json()).data.roomId, "R102");
  });
});
