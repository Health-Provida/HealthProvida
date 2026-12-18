import { test, expect } from "@playwright/test";
for (const width of [320, 390, 768]) {
  test("Patient navigation at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/contact");
    await expect(
      page.getByRole("heading", { name: /here to help/i }).first(),
    ).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    if (width < 768) {
      await expect(nav).toBeVisible();
      await nav.getByText("Search").click();
      await expect(page).toHaveURL(/\/search$/);
    } else await expect(nav).toBeHidden();
  });
}
for (const portal of ["admin", "provider", "lab", "imaging-center", "hmo"]) {
  test(
    portal + " deep link and offline recovery",
    async ({ page, context }) => {
      await page.goto("/" + portal);
      await expect(page).toHaveURL(new RegExp("/" + portal + "/login$"));
      await page.reload();
      await expect(page.locator("input[type=email]")).toBeVisible();
      await context.setOffline(true);
      await expect(page.getByText(/You are offline/)).toBeVisible();
      await context.setOffline(false);
      await expect(page.getByText(/You are offline/)).toHaveCount(0);
    },
  );
}
test("Public policies and contact metadata", async ({ page }) => {
  for (const route of [
    "terms",
    "privacy",
    "payment-terms",
    "non-discrimination",
  ]) {
    await page.goto("/" + route);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  await page.goto("/contact");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    /Contact/,
  );
});

test("hmo protected routes and password recovery", async ({ page }) => {
  await page.goto("/hmo/eligibility/123");
  await expect(page).toHaveURL(/\/hmo\/login$/);
  await page.getByRole("link", { name: /forgot password/i }).click();
  await expect(page.getByRole("button", { name: /send reset instructions/i })).toBeVisible();
});
