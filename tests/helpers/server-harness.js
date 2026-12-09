const http = require("http");
const { createApp: createInventoryApp } = require("../../src/inventory");
const { createApp: createBookingApp } = require("../../src/booking");
const { createApp: createGatewayApp } = require("../../src/gateway");

function listen(app, port = 0) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: address.port, url: `http://127.0.0.1:${address.port}` });
    });
  });
}

function closeServer(server) {
  if (!server || !server.listening) return Promise.resolve();
  return new Promise(resolve => {
    server.close(() => resolve());
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
  });
}

/**
 * Starts an isolated 3-service Reserva360 stack on ephemeral local ports.
 * Supports stopping and restarting Inventory API on the exact same port for failure/recovery tests.
 */
async function startIsolatedStack(options = {}) {
  const invStart = await listen(createInventoryApp(), 0);
  let inventoryServer = invStart.server;
  const inventoryPort = invStart.port;
  const inventoryUrl = invStart.url;

  const bookStart = await listen(
    createBookingApp({ inventoryUrl, timeoutMs: options.bookingTimeoutMs || 0 }),
    0
  );
  const bookingServer = bookStart.server;
  const bookingUrl = bookStart.url;

  const gwStart = await listen(
    createGatewayApp({ inventoryUrl, bookingUrl }),
    0
  );
  const gatewayServer = gwStart.server;
  const gatewayUrl = gwStart.url;

  return {
    inventoryUrl,
    bookingUrl,
    gatewayUrl,
    get inventoryServer() {
      return inventoryServer;
    },
    bookingServer,
    gatewayServer,
    async stopInventory() {
      await closeServer(inventoryServer);
    },
    async restartInventory() {
      await closeServer(inventoryServer);
      const restarted = await listen(createInventoryApp(), inventoryPort);
      inventoryServer = restarted.server;
      return restarted.url;
    },
    async resetAll() {
      await fetch(`${gatewayUrl}/api/admin/reset?resetMetrics=true`, { method: "POST" });
    },
    async closeAll() {
      await Promise.all([
        closeServer(gatewayServer),
        closeServer(bookingServer),
        closeServer(inventoryServer)
      ]);
    }
  };
}

module.exports = { startIsolatedStack, listen, closeServer };
