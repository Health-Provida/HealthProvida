import { expect, test } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";

test("patient imaging checkout, staff processing and private report delivery", async ({
  page,
  browser,
}) => {
  test.skip(!!process.env.E2E_BASE_URL, "Local fixture only");
  test.setTimeout(180000);
  const backend = await require("./imaging-backend.cjs")();
  const staff = await browser.newPage({ baseURL: "http://127.0.0.1:4180" });
  const failures: string[] = [];
  try {
    await backend.attach(page, 3);
    await backend.attach(staff, 1);
    for (const tab of [page, staff]) {
      tab.on("pageerror", (e) => failures.push(e.message));
      tab.setDefaultTimeout(12000);
    }
    await page.goto("/search");
    await page.getByRole("link", { name: "Find imaging centres" }).click();
    const search = page.getByRole("searchbox", {
      name: "Search imaging centres",
    });
    await search.fill("unavailable");
    await expect(page.getByText(/No matching scans/)).toBeVisible();
    await search.fill("Horizon MRI Ikeja");
    await page.getByRole("button", { name: "Choose a time" }).click();
    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString(
      "sv-SE",
      { timeZone: "Africa/Lagos" },
    );
    await page.getByLabel("Scan date").fill(tomorrow);
    await page.getByRole("button", { name: "10:00", exact: true }).click();
    await page.getByText("Sign in to book this scan").click();
    await page.getByPlaceholder("you@example.com").fill("3@example.invalid");
    await page.waitForTimeout(3100); // Login form's minimum submission interval
    await page.getByRole("button", { name: "Continue" }).click();
    await page
      .locator('input[inputmode="numeric"]')
      .first()
      .pressSequentially("123456");
    await expect(page.getByLabel("Scan date")).toHaveValue(tomorrow);
    await expect(
      page.getByRole("button", { name: "10:00", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("Your full name").fill("Test Patient");
    await page.getByRole("button", { name: /Pay .* with Paystack/ }).click();
    const checkout = page
      .frameLocator('iframe[src*="checkout.paystack.com"]')
      .last();
    await checkout.getByText("Test cancel").click();
    await page.getByRole("link", { name: "View my scans" }).click();
    await page.getByRole("button", { name: "Resume payment" }).click();
    await checkout.getByText("Test success").click();
    await expect(page.getByText(/Confirmed · New · Paid/)).toBeVisible({
      timeout: 15000,
    });
    const charge = backend.charge();
    expect(backend.initializations()).toBe(1);
    expect(charge).toMatchObject({
      amount: 1250050,
      currency: "NGN",
      email: "3@example.invalid",
    });
    const payload = JSON.stringify({ event: "charge.success", data: charge });
    const callback = (signature: string) =>
      backend.webhook(
        new Request("https://test.invalid/webhook", {
          method: "POST",
          body: payload,
          headers: { "x-paystack-signature": signature },
        }),
      );
    expect((await callback("0".repeat(128))).status).toBe(401);
    expect(
      (
        await callback(
          createHmac("sha512", "fixture").update(payload).digest("hex"),
        )
      ).status,
    ).toBe(200);
    await page.goto("/appointments");
    const records = page.getByRole("region", { name: "My scans" });
    await expect(records.getByRole("article")).toHaveCount(1);
    await expect(records).toContainText("Confirmed");
    await expect(records).toContainText(charge.reference);
    const code = await records.locator("strong").innerText();
    // Move the fixture to scan day without depending on the wall clock.
    await backend.db.exec("update imaging_appointments set starts_at=now()");
    await staff.goto("/imaging-center/payments");
    await staff.getByLabel("Email").fill("1@example.invalid");
    await staff.getByLabel("Password").fill("fixture-password");
    await staff.getByRole("button", { name: "Sign in" }).click();
    await expect(staff.getByText(charge.reference)).toBeVisible();
    await expect(staff.locator("tbody")).toContainText("12,500.5");
    const nav = staff.getByRole("navigation");
    await nav
      .getByRole("button", { name: "Appointments", exact: true })
      .click();
    await staff.getByRole("button", { name: "Check in patient" }).click();
    const dialog = staff.getByRole("dialog");
    await dialog.getByLabel("Booking code").fill(code);
    await dialog.getByRole("button", { name: "Look up booking" }).click();
    await dialog
      .getByRole("button", { name: "Confirm patient check-in", exact: true })
      .click();
    await expect(dialog).toBeHidden();
    await nav
      .getByRole("button", { name: "Imaging Orders", exact: true })
      .click();
    const order = staff.locator("tbody tr").filter({ hasText: "Test Patient" });
    for (const name of [
      "Accept",
      "Scan performed",
      "Start processing",
      "Upload result",
    ]) {
      await order.getByRole("button", { name, exact: true }).click();
    }
    const pdf = Buffer.from("%PDF-1.4\n% synthetic test report\n%%EOF");
    await dialog
      .locator("input[type=file]")
      .setInputFiles({
        name: "scan.pdf",
        mimeType: "application/pdf",
        buffer: pdf,
      });
    await dialog.getByRole("button", { name: "Upload result" }).click();
    await expect(order).toContainText("Result ready");
    await page.reload();
    await expect(records).toContainText("Report under review");
    await expect(records.getByText("Download report")).toHaveCount(0);
    await order.getByRole("button", { name: "Complete", exact: true }).click();
    await expect(order).toContainText("Completed");
    await page.goto("/results");
    const download = page.waitForEvent("download");
    await records.getByRole("button", { name: "Download report" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("scan-" + code + ".pdf");
    expect(await readFile(await file.path())).toEqual(pdf);
    expect(failures).toEqual([]);
  } catch (error) {
    console.error(
      (await staff.locator("body").innerText()).slice(-750),
      (await page.locator("main").allInnerTexts()).join("").slice(0, 500),
    );
    throw error;
  } finally {
    await staff.close();
    await page.close();
    await backend.db.close();
  }
});
