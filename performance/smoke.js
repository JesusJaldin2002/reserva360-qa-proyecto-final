import http from "k6/http";
import { check, sleep } from "k6";
import {
  BASE_URL,
  setupCleanState,
  executeReadFlow,
  executeBookingAttempt
} from "./common.js";

export const options = {
  vus: 1,
  duration: "1m",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    server_errors_5xx: ["rate<0.01"],
    "http_req_duration{type:read}": ["p(95)<800"],
    "http_req_duration{type:write}": ["p(95)<1500"],
    checks: ["rate>0.99"]
  }
};

export function setup() {
  setupCleanState();
}

export default function () {
  executeReadFlow("R101");
  executeBookingAttempt("R101", false);

  // En Smoke (1 VU secuencial) se restablece el estado en memoria por iteración
  // para validar creación real 201 en cada ciclo sin falsos 409.
  const reset = http.post(`${BASE_URL}/api/admin/reset`, null, {
    tags: { type: "admin", endpoint: "reset" }
  });
  check(reset, { "reset por iteración -> 200": r => r.status === 200 });

  sleep(1);
}
