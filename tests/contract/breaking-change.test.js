const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const { Verifier } = require("@pact-foundation/pact");
const { listen, closeServer } = require("../helpers/server-harness");

const PACT_FILE = path.resolve(__dirname, "./pacts/BookingAPI-InventoryAPI.json");

test("Breaking Change Demo — Pact Verifier detecta incompatibilidad cuando InventoryAPI renombra un campo obligatorio", async () => {
  assert.ok(fs.existsSync(PACT_FILE), "Ejecute primero test:contract:consumer para generar el contrato Pact");

  // Simula un proveedor con un cambio incompatible (renombra 'available' -> 'isAvailable' y 'status' -> 'holdStatus')
  const brokenProvider = express();
  brokenProvider.use(express.json());
  brokenProvider.get("/rooms/:id/availability", (req, res) => {
    if (req.params.id === "R999") {
      return res.status(404).json({ error: { code: "ROOM_NOT_FOUND", message: "No encontrada" } });
    }
    return res.status(200).json({
      roomId: req.params.id,
      isAvailable: req.params.id !== "R103", // BREAKING CHANGE: era 'available'
      checkedAt: new Date().toISOString()
    });
  });
  brokenProvider.post("/rooms/:id/reserve", (req, res) => {
    if (req.params.id === "R999") {
      return res.status(404).json({ error: { code: "ROOM_NOT_FOUND", message: "No encontrada" } });
    }
    if (req.params.id === "R102" || req.params.id === "R103") {
      return res.status(409).json({ error: { code: "ROOM_UNAVAILABLE", message: "No disponible" } });
    }
    return res.status(200).json({ roomId: req.params.id, reserved: true, holdStatus: "HELD" }); // BREAKING: era 'status'
  });

  const { server, url } = await listen(brokenProvider, 0);
  try {
    const verifier = new Verifier({
      provider: "InventoryAPI",
      providerBaseUrl: url,
      pactUrls: [PACT_FILE],
      logLevel: "error",
      stateHandlers: {
        "R101 exists and is available": async () => {},
        "R102 exists and is available": async () => {},
        "R102 is no longer available due to concurrent reservation": async () => {},
        "R103 exists and is unavailable": async () => {},
        "R999 does not exist": async () => {}
      }
    });

    await assert.rejects(
      () => verifier.verifyProvider(),
      /Verification failed|missing the following keys|available|status/i,
      "Pact Verifier debía fallar al detectar la ruptura del contrato"
    );
  } finally {
    await closeServer(server);
  }
});
