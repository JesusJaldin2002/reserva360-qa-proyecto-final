const crypto = require("crypto");

/**
 * Checks whether in-memory test reset endpoints are allowed in the current environment.
 * Disabled automatically when NODE_ENV === "production" or ENABLE_TEST_RESET === "false".
 */
function isTestResetEnabled() {
  return process.env.NODE_ENV !== "production" && process.env.ENABLE_TEST_RESET !== "false";
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[index].toFixed(2));
}

/**
 * Creates non-intrusive JSON structured logging and in-memory rolling metrics (1000 samples)
 * using high-resolution hrtime.bigint() timing and x-request-id correlation.
 */
function createObservability(serviceName, options = {}) {
  const excludedPaths = new Set(
    options.excludedPaths || ["/metrics", "/api/metrics", "/admin/reset", "/api/admin/reset"]
  );
  const maxSamples = options.maxSamples || 1000;
  const durations = [];
  let requestCount = 0;
  let failedRequestCount = 0;

  function middleware(req, res, next) {
    const incomingId = req.header("x-request-id");
    const requestId = incomingId && String(incomingId).trim()
      ? String(incomingId).trim()
      : `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

    req.requestId = requestId;
    res.setHeader("x-request-id", requestId);

    if (excludedPaths.has(req.path)) {
      return next();
    }

    const startNs = process.hrtime.bigint();
    res.on("finish", () => {
      const elapsedNs = process.hrtime.bigint() - startNs;
      const durationMs = Number((Number(elapsedNs) / 1e6).toFixed(2));

      requestCount += 1;
      if (res.statusCode >= 400) {
        failedRequestCount += 1;
      }

      durations.push(durationMs);
      if (durations.length > maxSamples) {
        durations.shift();
      }

      console.log(JSON.stringify({
        timestamp: new Date().toISOString(),
        service: serviceName,
        requestId,
        method: req.method,
        path: req.originalUrl || req.path,
        statusCode: res.statusCode,
        durationMs
      }));
    });

    return next();
  }

  function getMetrics() {
    const total = durations.reduce((acc, v) => acc + v, 0);
    return {
      service: serviceName,
      requestCount,
      failedRequestCount,
      averageDurationMs: durations.length ? Number((total / durations.length).toFixed(2)) : 0,
      p95DurationMs: percentile(durations, 95),
      samplesInWindow: durations.length
    };
  }

  function resetMetrics() {
    durations.length = 0;
    requestCount = 0;
    failedRequestCount = 0;
  }

  return { middleware, getMetrics, resetMetrics };
}

module.exports = {
  isTestResetEnabled,
  createObservability
};
