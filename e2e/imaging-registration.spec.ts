import { test, expect } from "@playwright/test";
test("applicant can correct a failed confirmation email and retry signup", async ({ page }) => {
  await page.route("**/auth/v1/signup**", async (route) => {
    const { email } = route.request().postDataJSON();
    if (email === "first@example.test") {
      return route.fulfill({
        status: 500,
        json: {
          code: "unexpected_failure",
          msg: "Error sending confirmation email",
        },
      });
    }
    return route.fulfill({ json: { id: "test-owner", email } });
  });
  await page.goto("/imaging-center/register");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Owner");
  await page.getByLabel("Email").fill("first@example.test");
  await page.getByLabel("Password").fill("example-test-only");
  const create = page.getByRole("button", { name: "Create account" });
  await create.click();
  await expect(page.getByRole("alert")).toContainText("Check your email address");
  await page.getByLabel("Email").fill("updated@example.test");
  await create.click();
  await expect(page.getByText(/Check your email to confirm/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("imaging registration from mobile landing to submitted status", async ({ page }) => {
  const email = "imaging@example.test";
  const user = {
    id: "11111111-1111-4111-8111-111111111111",
    email,
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  let submitted = false,
    verified = false;
  let draft: any;
  const rules = { required: [], versions: { terms: "1", fees: "2", data: "1" } };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(page.url() === "about:blank" ? url.href : page.url()).origin)
      return route.continue();
    if (url.pathname === "/auth/v1/token")
      return route.fulfill({
        json: {
          user,
          access_token: "test",
          refresh_token: "mock",
          expires_in: 3600,
          token_type: "bearer",
        },
      });
    if (url.pathname === "/functions/v1/imaging-access") {
      const { action, code } = route.request().postDataJSON();
      if (action === "verify") verified = code === "123456";
      return route.fulfill({ json: { ok: verified } });
    }
    if (url.pathname === "/functions/v1/imaging-registration") {
      expect(verified).toBe(true);
      const data = route.request().postDataJSON();
      if (data.action === "list")
        return route.fulfill({
          json: {
            rules,
            entries: draft ? [{ ...draft, status: submitted ? "Submitted" : "Draft" }] : [],
          },
        });
      draft = {
        id: data.id,
        draft: data.application,
        step: data.step,
        updated_at: new Date().toISOString(),
      };
      if (data.action === "save") return route.fulfill({ json: { id: data.id } });
      expect(data.application.services[0].price).toBe("40000");
      submitted = true;
      return route.fulfill({ json: { id: data.id } });
    }
    return route.abort();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/imaging-center/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-size", "52px");
  await expect(page.getByRole("navigation", { name: "Primary Navigation" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-size", "32px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel("Open navigation menu").click();
  await page.getByLabel("Close navigation menu").click();
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await page.getByText("Already have an account? Sign in").click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("example-test-only");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email code").fill("000000");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Email code").fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  const fill = (label: string, value: string) => page.getByLabel(label).first().fill(value);
  const next = () => page.getByRole("button", { name: "Continue" }).click();
  await fill("Imaging center name", "Sunrise");
  await fill("Registration number", "RC-123");
  await fill("Primary contact name", "Test Owner");
  await fill("Contact phone", "08012345678");
  await next();
  await fill("Branch name", "Main");
  await fill("Branch phone", "08012345678");
  await fill("Street address", "123 Example Street");
  await fill("City or district", "Ikeja");
  await fill("State or FCT", "Lagos");
  await page.getByText("Save progress").click();
  await expect(page.getByText(/Progress saved/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Branch name")).toHaveValue("Main");
  await next();
  await page.getByLabel("MRI", { exact: true }).check();
  await page.getByRole("button", { name: "+ MRI Brain" }).click();
  await fill("Price", "40000");
  await next();
  await expect(page.getByRole("link", { name: /Fee agreement/ })).toHaveAttribute(
    "href",
    "/payment-terms?agreement=fees&version=2",
  );
  await expect(page.getByRole("link", { name: /Data processing agreement/ })).toHaveAttribute(
    "href",
    "/privacy?agreement=data&version=1",
  );
  for (const item of await page.getByLabel(/I sign the/).all()) await item.check();
  await page.getByLabel("I confirm").check();
  await page.getByLabel("I agree").check();
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByText(/Application submitted · Pending verification/)).toBeVisible();
});
