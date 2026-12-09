const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Verifier } = require("@pact-foundation/pact");
const { createApp: createInventoryApp } = require("../../../src/inventory");
const { listen, closeServer } = require("../../helpers/server-harness");

const PACT_FILE = path.resolve(__dirname, "../pacts/BookingAPI-InventoryAPI.json");

test("Provider Verification — InventoryAPI cumple todas las interacciones del contrato Pact", async () => {
  assert.ok(fs.existsSync(PACT_FILE), `No se encontró el archivo Pact en ${PACT_FILE}`);

  const { server, url } = await listen(createInventoryApp(), 0);

  async function resetInventory() {
    const res = await fetch(`${url}/admin/reset`, { method: "POST" });
    assert.equal(res.status, 200);
  }

  try {
    const verifier = new Verifier({
      provider: "InventoryAPI",
      providerBaseUrl: url,
      pactUrls: [PACT_FILE],
      logLevel: "warn",
      stateHandlers: {
        "R101 exists and is available": async () => {
          await resetInventory();
        },
        "R102 exists and is available": async () => {
          await resetInventory();
        },
        "R102 is no longer available due to concurrent reservation": async () => {
          await resetInventory();
          const reserveRes = await fetch(`${url}/rooms/R102/reserve`, { method: "POST" });
          assert.equal(reserveRes.status, 200);
        },
        "R103 exists and is unavailable": async () => {
          await resetInventory();
        },
        "R999 does not exist": async () => {
          await resetInventory();
        }
      }
    });

    await verifier.verifyProvider();
  } finally {
    await closeServer(server);
  }
});
