import http from "k6/http";
import { sleep } from "k6";
import { setupCleanState, executeReadFlow, executeBookingAttempt } from "./common.js";

http.setResponseCallback(http.expectedStatuses({ min: 200, max: 299 }, 409));

export const options = {
  stages: [
    { duration: "1m", target: 15 },
    { duration: "1m", target: 15 },
    { duration: "1m", target: 30 },
    { duration: "1m", target: 30 },
    { duration: "1m", target: 50 },
    { duration: "2m", target: 50 },
    { duration: "1m", target: 0 }
  ],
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
  const roomId = __ITER % 2 === 0 ? "R101" : "R102";
  executeReadFlow(roomId);
  executeBookingAttempt(roomId, true);
  sleep(1);
}
