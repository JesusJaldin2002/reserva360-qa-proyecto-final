const express = require("express");
const { isTestResetEnabled, createObservability } = require("./observability");

function buildFetchOptions(method, requestId, timeoutMs) {
  const opts = {
    method,
    headers: { "x-request-id": requestId || "internal-client" }
  };
  if (timeoutMs > 0) {
    opts.signal = AbortSignal.timeout(timeoutMs);
  }
  return opts;
}

async function checkRoomAvailability(inventoryUrl, roomId, requestId, timeoutMs = 0) {
  const response = await fetch(
    `${inventoryUrl}/rooms/${encodeURIComponent(roomId)}/availability`,
    buildFetchOptions("GET", requestId, timeoutMs)
  );
  const body = await response.json();
  return { ok: response.ok, status: response.status, body };
}

async function reserveInventoryRoom(inventoryUrl, roomId, requestId, timeoutMs = 0) {
  const response = await fetch(
    `${inventoryUrl}/rooms/${encodeURIComponent(roomId)}/reserve`,
    buildFetchOptions("POST", requestId, timeoutMs)
  );
  const body = await response.json();
  return { ok: response.ok, status: response.status, body };
}

function createApp(options = {}) {
  const app = express();
  const obs = createObservability("booking-api");
  const inventoryUrl = options.inventoryUrl || process.env.INVENTORY_URL || "http://localhost:4001";
  const timeoutMs = Number(options.timeoutMs || process.env.INVENTORY_TIMEOUT_MS || 0);
  const bookings = [];
  let nextId = 1;

  app.use(express.json());
  app.use(obs.middleware);

  app.get("/health", (_req, res) => {
    res.json({ service: "booking-api", status: "UP" });
  });

  app.get("/metrics", (_req, res) => {
    res.status(200).json(obs.getMetrics());
  });

  app.get("/bookings", (_req, res) => {
    res.json({ data: bookings });
  });

  app.post("/bookings", async (req, res) => {
    const { customerName, roomId, nights } = req.body || {};
    if (
      typeof customerName !== "string" ||
      !customerName.trim() ||
      typeof roomId !== "string" ||
      !Number.isInteger(nights) ||
      nights < 1 ||
      nights > 30
    ) {
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "customerName, roomId y nights (1-30) son obligatorios" }
      });
    }

    try {
      const availability = await checkRoomAvailability(inventoryUrl, roomId, req.requestId, timeoutMs);
      if (!availability.ok) {
        return res.status(availability.status).json(availability.body);
      }
      if (!availability.body.available) {
        return res.status(409).json({
          error: { code: "ROOM_UNAVAILABLE", message: "La habitación no está disponible" }
        });
      }

      const reservation = await reserveInventoryRoom(inventoryUrl, roomId, req.requestId, timeoutMs);
      if (!reservation.ok) {
        return res.status(reservation.status).json(reservation.body);
      }

      const booking = {
        id: `B${String(nextId++).padStart(4, "0")}`,
        customerName: customerName.trim(),
        roomId,
        nights,
        status: "CONFIRMED",
        createdAt: new Date().toISOString()
      };
      bookings.push(booking);
      return res.status(201).json({ data: booking });
    } catch (_error) {
      return res.status(503).json({
        error: {
          code: "INVENTORY_SERVICE_UNAVAILABLE",
          message: "No fue posible comunicarse con Inventario"
        }
      });
    }
  });

  app.post("/admin/reset", (req, res) => {
    if (!isTestResetEnabled()) {
      return res.status(403).json({
        error: { code: "FORBIDDEN_IN_PRODUCTION", message: "Reset deshabilitado en producción" }
      });
    }
    bookings.length = 0;
    nextId = 1;
    if (req.query.resetMetrics === "true") {
      obs.resetMetrics();
    }
    return res.status(200).json({ service: "booking-api", reset: true });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.BOOKING_PORT || 4002);
  const inventoryUrl = process.env.INVENTORY_URL || "http://localhost:4001";
  const app = createApp({ inventoryUrl });
  app.listen(port, () => console.log(`Booking API listening on ${port}; inventory=${inventoryUrl}`));
}

module.exports = { createApp, checkRoomAvailability, reserveInventoryRoom };
