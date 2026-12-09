import { Page, Locator } from "@playwright/test";

export class BookingPage {
  readonly systemStatus: Locator;
  readonly roomCards: Locator;
  readonly customerNameInput: Locator;
  readonly roomSelect: Locator;
  readonly nightsInput: Locator;
  readonly submitButton: Locator;
  readonly statusMessage: Locator;
  readonly bookingList: Locator;
  readonly bookingRows: Locator;

  constructor(private readonly page: Page) {
    this.systemStatus = page.locator("#system-status");
    this.roomCards = page.locator("#room-list .room");
    this.customerNameInput = page.getByLabel("Nombre del huésped");
    this.roomSelect = page.getByLabel("Habitación");
    this.nightsInput = page.getByLabel("Noches");
    this.submitButton = page.getByRole("button", { name: "Confirmar reserva" });
    this.statusMessage = page.getByRole("status");
    this.bookingList = page.locator("#booking-list");
    this.bookingRows = page.locator("#booking-list .booking-row");
  }

  async goto() {
    await this.page.goto("/");
  }

  getRoomCard(roomId: string): Locator {
    return this.roomCards.filter({ hasText: roomId });
  }

  getRoomStatusPill(roomId: string): Locator {
    return this.getRoomCard(roomId).locator(".pill");
  }

  getRoomOption(roomId: string): Locator {
    return this.roomSelect.locator(`option[value="${roomId}"]`);
  }

  async fillAndSubmitBooking(customerName: string, roomId: string, nights: number | string) {
    await this.customerNameInput.fill(customerName);
    if (roomId) {
      await this.roomSelect.selectOption(roomId);
    }
    await this.nightsInput.fill(String(nights));
    await this.submitButton.click();
  }
}
