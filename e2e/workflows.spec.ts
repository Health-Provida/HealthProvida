import { test, expect } from "@playwright/test";
const fixture = (key: string) => {
  const value = process.env["E2E_" + key];
  if (!value) throw new Error("Missing E2E_" + key);
  return value;
};
test.describe("Seeded staging workflows", () => {
  test.skip(
    !process.env.E2E_BASE_URL || process.env.E2E_RUN_WORKFLOWS !== "1",
    "Requires seeded staging accounts and Paystack test mode",
  );
  test("Patient searches, books and finds the paid appointment", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      baseURL: fixture("BASE_URL"),
      storageState: fixture("PATIENT_STATE"),
    });
    const page = await ctx.newPage();
    await page.goto("/search");
    await page
      .getByText(fixture("CLINIC_NAME"), { exact: true })
      .first()
      .click();
    await page
      .getByRole("button", { name: /Book Now|Book an Appointment/i })
      .first()
      .click();
    await page.getByPlaceholder("Enter your full name").fill("Staging Patient");
    await page
      .getByPlaceholder("e.g. 08012345678")
      .fill(fixture("PATIENT_PHONE"));
    await page
      .getByPlaceholder("you@example.com")
      .fill(fixture("PATIENT_EMAIL"));
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await page.getByPlaceholder(/Started having/).fill("Staging booking test");
    await next.click();
    await page.getByText("None of these apply to me", { exact: true }).click();
    await page.getByRole("button", { name: /Continue to Symptom/ }).click();
    await next.click();
    await next.click();
    await page
      .getByRole("button", { name: /\d+:\d+\s*[AP]M/i })
      .first()
      .click();
    await next.click();
    await page.getByRole("button", { name: /^Pay / }).click();
    const checkout = page.frameLocator('iframe[src*="paystack"]').last();
    await checkout
      .getByText(/success/i)
      .first()
      .click();
    await expect(
      page.getByText("Booking Confirmed!", { exact: true }),
    ).toBeVisible({ timeout: 60000 });
    await page.goto("/appointments");
    await expect(
      page.getByText(fixture("CLINIC_NAME"), { exact: true }).first(),
    ).toBeVisible();
    await ctx.close();
  });
  test("Provider checks in a queued patient and replies", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      baseURL: fixture("BASE_URL"),
      storageState: fixture("PROVIDER_STATE"),
    });
    const p = await ctx.newPage();
    await p.goto("/provider/today");
    await p.goto("/provider/appointments/" + fixture("PROVIDER_APPOINTMENT"));
    await p.getByRole("button", { name: "Check In", exact: true }).click();
    await p.getByRole("button", { name: "Confirm check in" }).click();
    await p.goto("/provider/messages");
    await p
      .getByText(fixture("CONVERSATION_PATIENT"), { exact: true })
      .first()
      .click();
    const message = "Staging reply " + Date.now();
    await p.getByPlaceholder("Write a reply…").fill(message);
    await p.getByRole("button", { name: "Send", exact: true }).click();
    await expect(p.getByText(message, { exact: true })).toBeVisible();
    await ctx.close();
  });
  test("Laboratory collects sample and publishes result", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      baseURL: fixture("BASE_URL"),
      storageState: fixture("LAB_STATE"),
    });
    const p = await ctx.newPage();
    const order = fixture("LAB_ORDER");
    await p.goto("/lab/orders/" + order);
    await p.getByRole("button", { name: "Accept order" }).click();
    await p.getByRole("button", { name: "Mark sample collected" }).click();
    await p.getByRole("button", { name: "Enter results" }).click();
    await p
      .getByRole("row")
      .filter({ has: p.getByRole("cell", { name: order, exact: true }) })
      .first()
      .getByRole("link", { name: "Open" })
      .click();
    await p.getByRole("button", { name: "Add analyte" }).click();
    await p.getByLabel("Analyte", { exact: true }).fill("Staging control");
    await p.locator("tbody tr").first().locator("input").nth(1).fill("5");
    await p.getByLabel("Reference range").fill("4–8");
    await p.getByRole("button", { name: /Publish.*PDF/i }).click();
    await expect(
      p.getByText("Published", { exact: true }).first(),
    ).toBeVisible();
    await ctx.close();
  });
  test("Administrator approves an application and opens its clinic", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      baseURL: fixture("BASE_URL"),
      storageState: fixture("ADMIN_STATE"),
    });
    const p = await ctx.newPage();
    await p.goto("/admin/verification");
    await p
      .locator("summary")
      .getByText(fixture("APPLICATION_NAME"), { exact: true })
      .or(p.locator("summary").filter({ hasText: fixture("APPLICATION_NAME") }))
      .first()
      .click();
    await p
      .getByRole("button", { name: "Approve provider application" })
      .click();
    await p.getByRole("link", { name: "View approved clinic" }).click();
    await expect(
      p.getByText(fixture("APPLICATION_NAME"), { exact: true }).first(),
    ).toBeVisible();
    await ctx.close();
  });
});
