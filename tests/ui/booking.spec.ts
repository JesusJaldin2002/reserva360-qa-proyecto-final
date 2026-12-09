import { test, expect } from "./fixtures/testFixtures";

test.describe("Reserva360 — Suite E2E UI", () => {
  test("UI-01: la pantalla carga y presenta las habitaciones disponibles @desktop @mobile @smoke", async ({
    bookingPage,
    page
  }) => {
    await bookingPage.goto();

    await expect(page.getByRole("heading", { name: "Habitaciones disponibles" })).toBeVisible();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");
    await expect(bookingPage.roomCards).toHaveCount(3);

    await expect(bookingPage.getRoomStatusPill("R101")).toHaveText("Disponible");
    await expect(bookingPage.getRoomStatusPill("R102")).toHaveText("Disponible");
    await expect(bookingPage.getRoomStatusPill("R103")).toHaveText("No disponible");

    await expect(bookingPage.getRoomOption("R101")).toHaveCount(1);
    await expect(bookingPage.getRoomOption("R102")).toHaveCount(1);
  });

  test("UI-02: la habitación no disponible (R103) no puede seleccionarse para una nueva reserva @desktop", async ({
    bookingPage
  }) => {
    await bookingPage.goto();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");

    await expect(bookingPage.getRoomStatusPill("R103")).toHaveText("No disponible");
    await expect(bookingPage.getRoomOption("R103")).toHaveCount(0);

    await expect(bookingPage.roomSelect).not.toContainText("R103");
  });

  test("UI-03: un usuario completa una reserva válida y recibe confirmación @desktop @mobile @critical", async ({
    bookingPage
  }) => {
    await bookingPage.goto();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");

    await bookingPage.fillAndSubmitBooking("Ana Pérez", "R101", 2);

    await expect(bookingPage.statusMessage).toHaveText("Reserva B0001 confirmada correctamente.");
  });

  test("UI-04: una solicitud inválida o incompleta muestra validación comprensible @desktop", async ({
    bookingPage
  }) => {
    await bookingPage.goto();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");

    // 1. Envío con formulario incompleto: validación nativa HTML5 bloquea el envío
    await bookingPage.submitButton.click();
    const isCustomerValid = await bookingPage.customerNameInput.evaluate(
      (el: HTMLInputElement) => el.checkValidity()
    );
    const nativeMsg = await bookingPage.customerNameInput.evaluate(
      (el: HTMLInputElement) => el.validationMessage
    );
    expect(isCustomerValid).toBe(false);
    expect(nativeMsg.length).toBeGreaterThan(0);
    await expect(bookingPage.bookingList).toHaveText("Todavía no hay reservas.");

    // 2. Envío con solo espacios en blanco (pasa minlength=2 pero falla validación de negocio en Booking API)
    await bookingPage.fillAndSubmitBooking("   ", "R101", 2);
    await expect(bookingPage.statusMessage).toContainText(
      "customerName, roomId y nights (1-30) son obligatorios"
    );
    await expect(bookingPage.bookingList).toHaveText("Todavía no hay reservas.");
  });

  test("UI-05: después de confirmar una reserva, la habitación deja de estar disponible y aparece en el listado @desktop @critical", async ({
    bookingPage
  }) => {
    await bookingPage.goto();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");

    await bookingPage.fillAndSubmitBooking("Carlos Mendoza", "R101", 3);
    await expect(bookingPage.statusMessage).toHaveText("Reserva B0001 confirmada correctamente.");

    // La tarjeta de R101 cambia a No disponible y desaparece del selector
    await expect(bookingPage.getRoomStatusPill("R101")).toHaveText("No disponible");
    await expect(bookingPage.getRoomOption("R101")).toHaveCount(0);

    // La reserva confirmada se muestra en el listado
    await expect(bookingPage.bookingRows).toHaveCount(1);
    await expect(bookingPage.bookingRows.first()).toContainText(
      "B0001 · Carlos Mendoza · R101 · 3 noches · CONFIRMED"
    );

    // R102 permanece disponible y seleccionable
    await expect(bookingPage.getRoomStatusPill("R102")).toHaveText("Disponible");
    await expect(bookingPage.getRoomOption("R102")).toHaveCount(1);
  });

  test("UI-06: tras recargar la página se conserva el estado de inventario y el historial de reservas @desktop", async ({
    bookingPage,
    page
  }) => {
    await bookingPage.goto();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");

    await bookingPage.fillAndSubmitBooking("Elena Vargas", "R101", 4);
    await expect(bookingPage.statusMessage).toHaveText("Reserva B0001 confirmada correctamente.");

    await page.reload();
    await expect(bookingPage.systemStatus).toHaveText("Servicios operativos");
    await expect(bookingPage.getRoomStatusPill("R101")).toHaveText("No disponible");
    await expect(bookingPage.getRoomOption("R101")).toHaveCount(0);
    await expect(bookingPage.getRoomOption("R102")).toHaveCount(1);
    await expect(bookingPage.bookingRows).toHaveCount(1);
    await expect(bookingPage.bookingRows.first()).toContainText("B0001 · Elena Vargas · R101 · 4 noches · CONFIRMED");
  });
});
