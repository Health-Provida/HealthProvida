import { test, expect } from "@playwright/test";

test("a new applicant can review and retry a lab application", async ({ page }) => {
  const user = {
    id: "91dc5b65-1af7-417d-baa4-303f760ec2aa",
    email: "owner@example.test",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
  };
  const submissions: unknown[] = [];
  let draft: unknown = null;
  let verified = false;
  const config = {
    checklist: ["Regulator licence"],
    agreements: { "Terms of service": "1.0", Fees: "1.0", "Data processing agreement": "1.0" },
  };
  await page.route("https://**/*", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/lab_identity"))
      return route.fulfill({ json: { verified, membership: null } });
    if (path.endsWith("/lab-access")) {
      const { action, code } = request.postDataJSON();
      if (action === "verify") {
        expect(code).toBe("123456");
        verified = true;
      }
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith("/lab-report")) return route.fulfill({ json: { id: "document-id" } });
    if (path === "/auth/v1/token") {
      expect(request.postDataJSON().password).toBe("test-password");
      return route.fulfill({
        json: {
          access_token: "test",
          refresh_token: "test",
          expires_in: 3600,
          token_type: "bearer",
          user,
        },
      });
    }
    if (path === "/auth/v1/user") return route.fulfill({ json: user });
    if (path.endsWith("/lab_application")) {
      const { action, payload } = request.postDataJSON();
      if (action === "load") return route.fulfill({ json: { draft, config } });
      if (action === "save") {
        draft = payload;
        return route.fulfill({ json: {} });
      }
      submissions.push(payload.form);
      return submissions.length === 1
        ? route.fulfill({ status: 400, json: { message: "test failure" } })
        : route.fulfill({ json: { existing: false, email: user.email } });
    }
    if (path.startsWith("/rest/v1/")) return route.fulfill({ json: [] });
    return route.abort();
  });
  await page.goto("/lab/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Diagnostic Network");
  await page.setViewportSize({ width: 375, height: 812 });
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
  await fits();
  await page.getByText("Register your laboratory").filter({ visible: true }).first().click();
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByText("Send verification code").click();
  await page.getByLabel("Verification code").fill("123456");
  await page.getByText("Verify and sign in").click();
  const next = () => page.getByRole("button", { name: /Continue/ }).click();
  await page.getByLabel("Laboratory name").fill("Test Laboratory");
  await page.getByLabel("Registration number").fill("TEST-123");
  await page.getByText("Save draft", { exact: true }).click();
  await expect(page.getByText(/Draft saved/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Registration number")).toHaveValue("TEST-123");
  await page.getByLabel("Primary contact name").fill("Test Owner");
  await page.getByLabel("Contact phone").fill("08012345678");
  await next();
  await page.getByLabel("Street address").fill("1 Test Street");
  await page.getByLabel("City").fill("Ikeja");
  await page.getByLabel("State").fill("Lagos");
  await fits();
  await next();
  await next();
  await expect(page.getByRole("alert")).toContainText("Choose a department");
  await page.getByLabel("Haematology").check();
  await next();
  await page.getByText("Edit", { exact: true }).first().click();
  await page.getByLabel("Laboratory name").fill("Updated Laboratory");
  await page.getByText("Save and return to review").click();
  await page
    .getByLabel("Regulator licence")
    .setInputFiles({
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("fixture"),
    });
  await expect(page.getByText(/1 of 1 documents/)).toBeVisible();
  for (const box of await page.getByRole("checkbox", { name: /I agree/ }).all()) await box.check();
  await page.getByText("Submit application", { exact: true }).click();
  await page.getByText("Retry submission").click();
  await expect(page.getByRole("heading", { name: "Application submitted" })).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toEqual(submissions[0]);
  expect(submissions[1]).toMatchObject({
    evidence: { "Regulator licence": "document-id" },
    lab_name: "Updated Laboratory",
    agreements: config.agreements,
    branches: [{ city: "Ikeja" }],
    test_catalog: { selected_categories: ["Haematology"] },
  });
});
