import { expect, test } from "@playwright/test";

test("scan request, centre counter-offer, patient acceptance and checkout", async ({
  page,
  browser,
}) => {
  test.skip(!!process.env.E2E_BASE_URL, "Local fixture only");
  test.setTimeout(180000);
  const backend = await require("./imaging-backend.cjs")();
  const staff = await browser.newPage({ baseURL: "http://127.0.0.1:4180" });
  try {
    await backend.db.exec("update imaging_services set booking_mode='request'");
    await backend.attach(page, 3);
    await backend.attach(staff, 1);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/imaging");
    await page.getByRole("button", { name: "Request to Book" }).click();
    await page.getByText("Sign in to request this scan").click();
    await page.getByPlaceholder("you@example.com").fill("3@example.invalid");
    await page.waitForTimeout(3100);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.locator('input[inputmode="numeric"]').first().pressSequentially("123456");
    const date = new Date(Date.now() + 2 * 86400000).toLocaleDateString("sv-SE", {
      timeZone: "Africa/Lagos",
    });
    await page.getByLabel("Your full name").fill("Test Patient");
    await page.getByLabel("Preferred scan date").fill(date);
    await page.getByLabel("Preferred window").selectOption("Morning");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Awaiting center response")).toBeVisible();
    expect(backend.initializations()).toBe(0);

    await staff.goto("/imaging-center/appointments");
    await staff.getByLabel("Email").fill("1@example.invalid");
    await staff.getByLabel("Password").fill("fixture-password");
    await staff.getByRole("button", { name: "Sign in" }).click();
    await staff.getByLabel("Email code").fill("123456");
    await staff.getByRole("button", { name: "Verify code" }).click();
    const queue = staff.getByRole("region", { name: "Scan requests" });
    await queue.locator("summary").click();
    await queue.getByLabel("Start time (WAT)").fill("14:30");
    await queue.getByRole("button", { name: "Propose new time" }).click();
    await expect(queue).toContainText("0 awaiting reply");
    await expect(page.getByText("New time proposed")).toBeVisible({ timeout: 16000 });
    await expect(page.getByText(/Scan time ·/)).toContainText("14:30");
    await page.getByRole("button", { name: "Accept new time" }).click();
    expect(backend.initializations()).toBe(0);
    await page.getByRole("button", { name: /Pay .* with Paystack/ }).click();
    await page
      .frameLocator('iframe[src*="checkout.paystack.com"]')
      .last()
      .getByText("Test success")
      .click();
    await expect(page.getByText(/Confirmed · Placed · Paid/)).toBeVisible({ timeout: 15000 });
    expect(backend.initializations()).toBe(1);
    await expect(page.getByText("Time agreed · Payment required")).toHaveCount(0);
    await staff.getByRole("button", { name: /Upcoming/ }).click();
    await expect(staff.locator("tbody")).toContainText("Test Patient", { timeout: 12000 });
    const { rows } = await backend.db.query("select status from imaging_private.scan_requests");
    expect(rows).toEqual([{ status: "Booked" }]);
  } finally {
    await staff.close();
    await backend.db.close();
  }
});
