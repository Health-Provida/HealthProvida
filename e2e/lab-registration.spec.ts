import { test, expect } from "@playwright/test";

test("a new applicant can review and retry a lab application", async ({
  page,
}) => {
  const user = {
    id: "91dc5b65-1af7-417d-baa4-303f760ec2aa",
    email: "owner@example.test",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
  };
  const submissions: unknown[] = [];
  await page.route("https://**/*", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/auth/v1/otp") return route.fulfill({ json: {} });
    if (path === "/auth/v1/verify") {
      expect(request.postDataJSON().token).toBe("123456");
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
    if (path === "/rest/v1/lab_applications" && request.method() === "POST") {
      submissions.push(request.postDataJSON());
      return submissions.length === 1
        ? route.fulfill({ status: 400, json: { message: "test failure" } })
        : route.fulfill({ status: 201, body: "" });
    }
    if (path.startsWith("/rest/v1/")) return route.fulfill({ json: [] });
    return route.abort();
  });
  await page.goto("/lab/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Diagnostic Network",
  );
  await page.setViewportSize({ width: 375, height: 812 });
  const fits = async () =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
  await fits();
  await page
    .getByText("Register your laboratory")
    .filter({ visible: true })
    .first()
    .click();
  await page.getByLabel("Email address").fill(user.email);
  await page.getByText("Send verification code").click();
  await page.locator("input[data-input-otp]").fill("123456");
  const next = () => page.getByRole("button", { name: /Continue/ }).click();
  await page.getByLabel("Laboratory name").fill("Test Laboratory");
  await page.getByLabel("Registration number").fill("TEST-123");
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
  await page.getByText("Submit application", { exact: true }).click();
  await page.getByText("Retry submission").click();
  await expect(
    page.getByRole("heading", { name: "Application submitted" }),
  ).toBeVisible();
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toEqual(submissions[0]);
  expect(submissions[1]).toMatchObject({
    applicant_id: user.id,
    lab_name: "Updated Laboratory",
    status: "pending",
    branches: [{ city: "Ikeja" }],
    test_catalog: { selected_categories: ["Haematology"] },
  });
});
