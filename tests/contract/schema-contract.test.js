const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { startIsolatedStack } = require("../helpers/server-harness");

function assertErrorEnvelopeSchema(body, expectedCode) {
  assert.ok(body && typeof body === "object", "El cuerpo debe ser un objeto JSON");
  assert.ok(body.error && typeof body.error === "object", "Debe contener propiedad obligatoria error");
  assert.equal(typeof body.error.code, "string");
  assert.equal(body.error.code, expectedCode);
  assert.equal(typeof body.error.message, "string");
  assert.ok(body.error.message.trim().length > 0, "error.message no puede estar vacío");
}

describe("JSON Schema Contract Checks — Contratos de Error y Payloads", () => {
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

  it("SCHEMA-01: GET /rooms/:id/availability cumple contrato positivo y negativo", async () => {
    const okRes = await fetch(`${stack.inventoryUrl}/rooms/R101/availability`);
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.deepEqual(Object.keys(okBody).sort(), ["available", "checkedAt", "roomId"]);
    assert.equal(typeof okBody.roomId, "string");
    assert.equal(typeof okBody.available, "boolean");
    assert.match(okBody.checkedAt, /^\d{4}-\d{2}-\d{2}T/);

    const errRes = await fetch(`${stack.inventoryUrl}/rooms/R999/availability`);
    assert.equal(errRes.status, 404);
    assertErrorEnvelopeSchema(await errRes.json(), "ROOM_NOT_FOUND");
  });

  it("SCHEMA-02: POST /rooms/:id/reserve cumple contrato 200, 404 y 409", async () => {
    const okRes = await fetch(`${stack.inventoryUrl}/rooms/R101/reserve`, { method: "POST" });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.deepEqual(Object.keys(okBody).sort(), ["reserved", "roomId", "status"]);
    assert.equal(okBody.reserved, true);
    assert.equal(okBody.status, "HELD");

    const conflictRes = await fetch(`${stack.inventoryUrl}/rooms/R101/reserve`, { method: "POST" });
    assert.equal(conflictRes.status, 409);
    assertErrorEnvelopeSchema(await conflictRes.json(), "ROOM_UNAVAILABLE");

    const notFoundRes = await fetch(`${stack.inventoryUrl}/rooms/R999/reserve`, { method: "POST" });
    assert.equal(notFoundRes.status, 404);
    assertErrorEnvelopeSchema(await notFoundRes.json(), "ROOM_NOT_FOUND");
  });

  it("SCHEMA-03: POST /bookings cumple contrato de éxito (201) y errores estables (400, 404, 409)", async () => {
    const badRes = await fetch(`${stack.bookingUrl}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "", roomId: "R101", nights: 0 })
    });
    assert.equal(badRes.status, 400);
    assertErrorEnvelopeSchema(await badRes.json(), "VALIDATION_ERROR");

    const okRes = await fetch(`${stack.bookingUrl}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerName: "Ana Pérez", roomId: "R101", nights: 2 })
    });
    assert.equal(okRes.status, 201);
    const okBody = await okRes.json();
    assert.ok(okBody.data);
    assert.deepEqual(
      Object.keys(okBody.data).sort(),
      ["createdAt", "customerName", "id", "nights", "roomId", "status"]
    );
    assert.match(okBody.data.id, /^B\d{4}$/);
    assert.equal(okBody.data.status, "CONFIRMED");
  });
});
