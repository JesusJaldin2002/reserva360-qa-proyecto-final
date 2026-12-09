const express = require("express");
const { isTestResetEnabled, createObservability } = require("./observability");

const INITIAL_ROOMS = [
  { id: "R101", name: "Suite Andina", type: "Suite", pricePerNight: 120, capacity: 2, available: true },
  { id: "R102", name: "Habitación Ejecutiva", type: "Doble", pricePerNight: 85, capacity: 2, available: true },
  { id: "R103", name: "Habitación Familiar", type: "Familiar", pricePerNight: 150, capacity: 4, available: false }
];

function createApp() {
  const app = express();
  const obs = createObservability("inventory-api");
  let rooms = structuredClone(INITIAL_ROOMS);

  app.use(express.json());
  app.use(obs.middleware);

  app.get("/health", (_req, res) => {
    res.json({ service: "inventory-api", status: "UP" });
  });

  app.get("/metrics", (_req, res) => {
    res.status(200).json(obs.getMetrics());
  });

  app.get("/rooms", (_req, res) => {
    res.json({ data: rooms });
  });

  app.get("/rooms/:id", (req, res) => {
    const room = rooms.find(r => r.id === req.params.id);
    if (!room) {
      return res.status(404).json({ error: { code: "ROOM_NOT_FOUND", message: "Habitación no encontrada" } });
    }
    return res.json({ data: room });
  });

  app.get("/rooms/:id/availability", (req, res) => {
    const room = rooms.find(r => r.id === req.params.id);
    if (!room) {
      return res.status(404).json({ error: { code: "ROOM_NOT_FOUND", message: "Habitación no encontrada" } });
    }
    return res.json({ roomId: room.id, available: room.available, checkedAt: new Date().toISOString() });
  });

  app.post("/rooms/:id/reserve", (req, res) => {
    const room = rooms.find(r => r.id === req.params.id);
    if (!room) {
      return res.status(404).json({ error: { code: "ROOM_NOT_FOUND", message: "Habitación no encontrada" } });
    }
    if (!room.available) {
      return res.status(409).json({ error: { code: "ROOM_UNAVAILABLE", message: "La habitación no está disponible" } });
    }
    room.available = false;
    return res.status(200).json({ roomId: room.id, reserved: true, status: "HELD" });
  });

  app.post("/admin/reset", (req, res) => {
    if (!isTestResetEnabled()) {
      return res.status(403).json({
        error: { code: "FORBIDDEN_IN_PRODUCTION", message: "Reset deshabilitado en producción" }
      });
    }
    rooms = structuredClone(INITIAL_ROOMS);
    if (req.query.resetMetrics === "true") {
      obs.resetMetrics();
    }
    return res.status(200).json({ service: "inventory-api", reset: true });
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.INVENTORY_PORT || 4001);
  const app = createApp();
  app.listen(port, () => console.log(`Inventory API listening on ${port}`));
}

module.exports = { createApp, INITIAL_ROOMS };
