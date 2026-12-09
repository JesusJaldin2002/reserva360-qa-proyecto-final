const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { PactV3, MatchersV3 } = require("@pact-foundation/pact");
const { createApp: createBookingApp, reserveInventoryRoom } = require("../../../src/booking");
const { listen, closeServer } = require("../../helpers/server-harness");

const { boolean, string, regex } = MatchersV3;
const PACTS_DIR = path.resolve(__dirname, "../pacts");

function createPact() {
  return new PactV3({
    consumer: "BookingAPI",
    provider: "InventoryAPI",
    dir: PACTS_DIR,
    logLevel: "warn"
  });
}

async function callBookingAgainstMock(mockUrl, payload) {
  const { server, url } = await listen(createBookingApp({ inventoryUrl: mockUrl }), 0);
  try {
    const response = await fetch(`${url}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    const body = await response.json();
    return { status: response.status, body };
  } finally {
    await closeServer(server);
  }
}

describe("Contract Tests — Consumer (BookingAPI -> InventoryAPI)", () => {
  it("CON-01 + CON-03: consulta disponibilidad (200) y reserva habitación disponible (200 HELD)", async () => {
    const pact = createPact();

    pact
      .addInteraction({
        states: [{ description: "R101 exists and is available" }],
        uponReceiving: "a GET availability request for available room R101",
        withRequest: {
          method: "GET",
          path: "/rooms/R101/availability"
        },
        willRespondWith: {
          status: 200,
          headers: { "Content-Type": "application/json" },
          body: {
            roomId: "R101",
            available: boolean(true),
            checkedAt: regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, "2026-12-09T04:00:00.000Z")
          }
        }
      })
      .addInteraction({
        states: [{ description: "R101 exists and is available" }],
        uponReceiving: "a POST reserve request for available room R101",
        withRequest: {
          method: "POST",
          path: "/rooms/R101/reserve"
        },
        willRespondWith: {
          status: 200,
          headers: { "Content-Type": "application/json" },
          body: {
            roomId: "R101",
            reserved: boolean(true),
            status: "HELD"
          }
        }
      });

    await pact.executeTest(async mockServer => {
      const res = await callBookingAgainstMock(mockServer.url, {
        customerName: "Ana Pérez",
        roomId: "R101",
        nights: 2
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.status, "CONFIRMED");
      assert.equal(res.body.data.roomId, "R101");
      assert.equal(res.body.data.nights, 2);
    });
  });

  it("CON-02: contrato de habitación inexistente en disponibilidad (404 ROOM_NOT_FOUND)", async () => {
    const pact = createPact();

    pact.addInteraction({
      states: [{ description: "R999 does not exist" }],
      uponReceiving: "a GET availability request for non-existent room R999",
      withRequest: {
        method: "GET",
        path: "/rooms/R999/availability"
      },
      willRespondWith: {
        status: 404,
        headers: { "Content-Type": "application/json" },
        body: {
          error: {
            code: "ROOM_NOT_FOUND",
            message: string("Habitación no encontrada")
          }
        }
      }
    });

    await pact.executeTest(async mockServer => {
      const res = await callBookingAgainstMock(mockServer.url, {
        customerName: "Lucía Gómez",
        roomId: "R999",
        nights: 1
      });
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, "ROOM_NOT_FOUND");
      assert.equal(typeof res.body.error.message, "string");
    });
  });

  it("CON-04: contrato de habitación no disponible en disponibilidad (200 available=false)", async () => {
    const pact = createPact();

    pact.addInteraction({
      states: [{ description: "R103 exists and is unavailable" }],
      uponReceiving: "a GET availability request for unavailable room R103",
      withRequest: {
        method: "GET",
        path: "/rooms/R103/availability"
      },
      willRespondWith: {
        status: 200,
        headers: { "Content-Type": "application/json" },
        body: {
          roomId: "R103",
          available: boolean(false),
          checkedAt: regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, "2026-12-09T04:00:00.000Z")
        }
      }
    });

    await pact.executeTest(async mockServer => {
      const res = await callBookingAgainstMock(mockServer.url, {
        customerName: "Carlos Ruiz",
        roomId: "R103",
        nights: 2
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, "ROOM_UNAVAILABLE");
    });
  });

  it("CON-05: contrato de conflicto al reservar habitación ocupada (409 ROOM_UNAVAILABLE)", async () => {
    const pact = createPact();

    pact
      .addInteraction({
        states: [{ description: "R102 exists and is available" }],
        uponReceiving: "a GET availability request for R102 before concurrent conflict",
        withRequest: {
          method: "GET",
          path: "/rooms/R102/availability"
        },
        willRespondWith: {
          status: 200,
          headers: { "Content-Type": "application/json" },
          body: {
            roomId: "R102",
            available: boolean(true),
            checkedAt: regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, "2026-12-09T04:00:00.000Z")
          }
        }
      })
      .addInteraction({
        states: [{ description: "R102 is no longer available due to concurrent reservation" }],
        uponReceiving: "a POST reserve request for already-taken room R102",
        withRequest: {
          method: "POST",
          path: "/rooms/R102/reserve"
        },
        willRespondWith: {
          status: 409,
          headers: { "Content-Type": "application/json" },
          body: {
            error: {
              code: "ROOM_UNAVAILABLE",
              message: string("La habitación no está disponible")
            }
          }
        }
      });

    await pact.executeTest(async mockServer => {
      const res = await callBookingAgainstMock(mockServer.url, {
        customerName: "Elena Soto",
        roomId: "R102",
        nights: 1
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, "ROOM_UNAVAILABLE");
      assert.equal(typeof res.body.error.message, "string");
    });
  });

  it("CON-06: contrato de error estable del proveedor al reservar habitación inexistente (404)", async () => {
    const pact = createPact();

    pact.addInteraction({
      states: [{ description: "R999 does not exist" }],
      uponReceiving: "a POST reserve request for non-existent room R999",
      withRequest: {
        method: "POST",
        path: "/rooms/R999/reserve"
      },
      willRespondWith: {
        status: 404,
        headers: { "Content-Type": "application/json" },
        body: {
          error: {
            code: "ROOM_NOT_FOUND",
            message: string("Habitación no encontrada")
          }
        }
      }
    });

    await pact.executeTest(async mockServer => {
      const result = await reserveInventoryRoom(mockServer.url, "R999", "pact-con-06");
      assert.equal(result.ok, false);
      assert.equal(result.status, 404);
      assert.equal(result.body.error.code, "ROOM_NOT_FOUND");
      assert.equal(typeof result.body.error.message, "string");
    });
  });
});
