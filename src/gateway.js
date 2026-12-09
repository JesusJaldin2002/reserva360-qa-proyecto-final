const express = require("express");
const path = require("path");
const { isTestResetEnabled, createObservability } = require("./observability");

function createApp(options = {}) {
  const app = express();
  const obs = createObservability("reserva360-gateway");
  const inventoryUrl = options.inventoryUrl || process.env.INVENTORY_URL || "http://localhost:4001";
  const bookingUrl = options.bookingUrl || process.env.BOOKING_URL || "http://localhost:4002";

  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use(express.json());
  app.use(obs.middleware);

  async function proxy(target, targetPath, req, res) {
    try {
      const headers = {
        "content-type": req.headers["content-type"] || "application/json",
        "x-request-id": req.requestId
      };
      const fetchOptions = { method: req.method, headers };
      if (!["GET", "HEAD"].includes(req.method)) {
        fetchOptions.body = JSON.stringify(req.body || {});
      }
      const queryIndex = req.url.indexOf("?");
      const queryString = queryIndex >= 0 ? req.url.slice(queryIndex) : "";
      const upstream = await fetch(`${target}${targetPath}${queryString}`, fetchOptions);
      const body = await upstream.text();
      return res
        .status(upstream.status)
        .type(upstream.headers.get("content-type") || "application/json")
        .send(body);
    } catch (_error) {
      return res.status(503).json({
        error: { code: "UPSTREAM_UNAVAILABLE", message: "Servicio temporalmente no disponible" }
      });
    }
  }

  app.use("/api/inventory", (req, res) => {
    const targetPath = req.path === "/" ? "/rooms" : req.path;
    return proxy(inventoryUrl, targetPath, req, res);
  });

  app.use("/api/bookings", (req, res) => {
    const targetPath = req.path === "/" ? "/bookings" : req.path;
    return proxy(bookingUrl, targetPath, req, res);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ service: "reserva360-gateway", status: "UP" });
  });

  app.get("/api/metrics", (_req, res) => {
    res.status(200).json(obs.getMetrics());
  });

  app.post("/api/admin/reset", async (req, res) => {
    if (!isTestResetEnabled()) {
      return res.status(403).json({
        error: { code: "FORBIDDEN_IN_PRODUCTION", message: "Reset deshabilitado en producción" }
      });
    }
    const suffix = req.query.resetMetrics === "true" ? "?resetMetrics=true" : "";
    try {
      const [invRes, bookRes] = await Promise.all([
        fetch(`${inventoryUrl}/admin/reset${suffix}`, { method: "POST" }),
        fetch(`${bookingUrl}/admin/reset${suffix}`, { method: "POST" })
      ]);
      if (!invRes.ok || !bookRes.ok) {
        return res.status(502).json({
          error: { code: "RESET_FAILED", message: "No fue posible reiniciar uno o más servicios" }
        });
      }
      if (req.query.resetMetrics === "true") {
        obs.resetMetrics();
      }
      return res.status(200).json({ reset: true });
    } catch (_error) {
      return res.status(503).json({
        error: { code: "UPSTREAM_UNAVAILABLE", message: "Servicio temporalmente no disponible para reset" }
      });
    }
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const app = createApp();
  app.listen(port, () => console.log(`Reserva360 UI/Gateway listening on ${port}`));
}

module.exports = { createApp };
