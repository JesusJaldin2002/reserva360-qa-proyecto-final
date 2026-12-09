import http from "k6/http";
import { check } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

export const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";

export const getDurationTrend = new Trend("get_endpoints_duration_ms", true);
export const postBookingDurationTrend = new Trend("post_booking_duration_ms", true);
export const confirmedBookings = new Counter("bookings_confirmed_201");
export const conflictBookings = new Counter("bookings_conflict_409");
export const serverErrorRate = new Rate("server_errors_5xx");
export const rawNon2xxRate = new Rate("raw_non_2xx_rate");

export function setupCleanState() {
  const res = http.post(`${BASE_URL}/api/admin/reset?resetMetrics=true`, null, {
    tags: { type: "admin", endpoint: "reset" }
  });
  check(res, { "setup reset responde 200": r => r.status === 200 });
}

export function executeReadFlow(roomId) {
  const health = http.get(`${BASE_URL}/api/health`, {
    tags: { type: "read", endpoint: "health" }
  });
  getDurationTrend.add(health.timings.duration);
  serverErrorRate.add(health.status >= 500 || health.status === 0);
  rawNon2xxRate.add(health.status >= 400 || health.status === 0);
  check(health, { "GET /api/health -> 200": r => r.status === 200 });

  const rooms = http.get(`${BASE_URL}/api/inventory/rooms`, {
    tags: { type: "read", endpoint: "rooms" }
  });
  getDurationTrend.add(rooms.timings.duration);
  serverErrorRate.add(rooms.status >= 500 || rooms.status === 0);
  rawNon2xxRate.add(rooms.status >= 400 || rooms.status === 0);
  check(rooms, { "GET /api/inventory/rooms -> 200": r => r.status === 200 });

  const avail = http.get(`${BASE_URL}/api/inventory/rooms/${roomId}/availability`, {
    tags: { type: "read", endpoint: "availability" }
  });
  getDurationTrend.add(avail.timings.duration);
  serverErrorRate.add(avail.status >= 500 || avail.status === 0);
  rawNon2xxRate.add(avail.status >= 400 || avail.status === 0);
  check(avail, { "GET availability -> 200": r => r.status === 200 });

  const bookings = http.get(`${BASE_URL}/api/bookings/bookings`, {
    tags: { type: "read", endpoint: "bookings_list" }
  });
  getDurationTrend.add(bookings.timings.duration);
  serverErrorRate.add(bookings.status >= 500 || bookings.status === 0);
  rawNon2xxRate.add(bookings.status >= 400 || bookings.status === 0);
  check(bookings, { "GET /api/bookings/bookings -> 200": r => r.status === 200 });
}

export function executeBookingAttempt(roomId, allowConflict = true) {
  const payload = JSON.stringify({
    customerName: `Perf VU-${__VU}-ITER-${__ITER}`,
    roomId,
    nights: 2
  });

  const res = http.post(`${BASE_URL}/api/bookings/bookings`, payload, {
    headers: { "content-type": "application/json" },
    tags: { type: "write", endpoint: "bookings_create" }
  });

  postBookingDurationTrend.add(res.timings.duration);
  serverErrorRate.add(res.status >= 500 || res.status === 0);
  rawNon2xxRate.add(res.status >= 400 || res.status === 0);

  if (res.status === 201) {
    confirmedBookings.add(1);
  } else if (res.status === 409) {
    conflictBookings.add(1);
  }

  if (allowConflict) {
    check(res, {
      "POST /bookings responde 201 o 409 controlado (sin 5xx)": r => r.status === 201 || r.status === 409
    });
  } else {
    check(res, {
      "POST /bookings responde 201 CONFIRMED": r => r.status === 201
    });
  }

  return res;
}
