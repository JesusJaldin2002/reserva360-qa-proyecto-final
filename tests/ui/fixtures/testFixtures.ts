import { test as base, expect } from "@playwright/test";
import { BookingPage } from "../pages/BookingPage";

type AppFixtures = {
  bookingPage: BookingPage;
};

export const test = base.extend<AppFixtures>({
  bookingPage: async ({ page, request }, use) => {
    const resetRes = await request.post("/api/admin/reset?resetMetrics=true");
    expect(resetRes.ok()).toBeTruthy();
    await use(new BookingPage(page));
  }
});

export { expect };
