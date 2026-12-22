import { test, expect, type Page } from "@playwright/test";
const user = {
  id: "91dc5b65-1af7-417d-baa4-303f760ec2aa",
  email: "staff@example.test",
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
};
async function login(page: Page, owner: boolean) {
  let verified = false;
  const membership = {
    labId: "1",
    role: owner ? "lab_admin" : "lab_technician",
    owner,
    name: "Central Laboratory",
    expires: "2099-01-01",
    branches: [{ id: 1, name: "Ikeja", address: "1 Test Road", hours: {} }],
  };
  const order = {
    id: 10,
    order_number: "LAB-001",
    patient_id: "81dc5b65-1af7-417d-baa4-303f760ec2aa",
    patient: { full_name: "Test Patient" },
    lab_branches: { name: "Ikeja" },
    lab_order_tests: [{ test_name: "FBC", price: 1500 }],
    collection_type: "walkin",
    collection_date: "2026-12-22",
    collection_time: "09:00",
    status: "processing",
    created_at: "2026-12-21",
    visit: {
      id: "v",
      path: "Instant",
      payment: "Paid",
      state: "Confirmed",
      checked_in: "2026-12-22",
      quote: { total: 1500, fee: 0 },
    },
  };
  const result = {
    id: 3,
    order_id: 10,
    patient: order.patient,
    patient_id: "81dc5b65-1af7-417d-baa4-303f760ec2aa",
    test_name: "FBC",
    sample_id: 1,
    status: "processing",
    created_at: "2026-12-22",
    updated_at: "2026-12-22",
    lab_result_rows: [{ analyte: "A", value: "1", ref_range: "", flag: "Normal" }],
  };
  let attempts = 0;
  let generated: Buffer | undefined;
  await page.route("https://**/*", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === "/auth/v1/token")
      return ok({
        access_token: "test",
        refresh_token: "test",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    if (path === "/auth/v1/user") return ok(user);
    if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
    if (path.endsWith("lab_identity"))
      return ok({ verified, membership: verified ? membership : null });
    if (path.endsWith("lab-access")) {
      const { action, code } = request.postDataJSON();
      if (action === "verify") verified = code === "123456";
      if (action === "logout") verified = false;
      return ok({ ok: verified });
    }
    if (path.endsWith("lab_workspace")) {
      expect(verified).toBeTruthy();
      return ok({ orders: [order], results: [result] });
    }
    if (path.endsWith("lab_manage"))
      return ok({
        profile: { digest_time: "07:00", expires_at: "2099-01-01" },
        calendar: [],
        master: [],
      });
    if (path.endsWith("lab-report")) {
      const data = await new Request(request.url(), {
        method: "POST",
        headers: request.headers(),
        body: request.postDataBuffer()!,
      }).formData();
      const file = data.get("file") as File;
      expect((await file.text()).startsWith("%PDF-")).toBe(true);
      attempts++;
      if (attempts === 1) {
        generated = Buffer.from(await file.arrayBuffer());
        return route.fulfill({ status: 503, json: { error: "Interrupted upload" } });
      }
      expect(Buffer.from(await file.arrayBuffer())).toEqual(generated);
      result.status = "published";
      return ok({ ok: true });
    }
    return route.abort();
  });
  await page.goto("/lab/dashboard");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByText("Send verification code").click();
  await page.getByLabel("Verification code").fill("123456");
  await page.getByText("Verify and sign in").click();
  await expect(page.getByText("Test Patient")).toBeVisible();
  return () => generated;
}
test("owner workspace, generated PDF and retry with direct upload", async ({ page }) => {
  const generated = await login(page, true);
  await page.goto("/lab/growth");
  await expect(page.getByLabel("Booking link")).toHaveValue(/laboratories.*source=poster/);
  await page.goto("/lab/results/3");
  await page.getByText("Generate and submit PDF").click();
  await expect(page.getByRole("alert")).toHaveText("Interrupted upload");
  expect(generated()!.length).toBeGreaterThan(1000);
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "report.pdf", mimeType: "application/pdf", buffer: generated()! });
  await page.getByText("Submit PDF", { exact: true }).click();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();
});
test("technician restrictions, mobile layout and shared device sign-out", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, false);
  await page.goto("/lab/payouts");
  await expect(page).toHaveURL(/lab\/dashboard/);
  await expect(page.getByText("Test Patient")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel("Account menu").click();
  await page.getByText("Sign out").click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Test Patient")).toHaveCount(0);
});
test("lab PWA keeps only static files and recovers connectivity", async ({ page, context }) => {
  await page.route("https://**/*", (r) => r.abort());
  await page.goto("/lab/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const manifest = await page.evaluate(
    async () => await (await fetch("/lab/manifest.webmanifest")).json(),
  );
  expect(manifest.scope).toBe("/lab/");
  await context.setOffline(true);
  await expect(page.getByText(/You’re offline/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/You’re offline/)).toHaveCount(0);
  const paths = await page.evaluate(async () => {
    const cache = await caches.open("hp-lab-static-v1");
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  expect(paths.length).toBeGreaterThan(0);
  expect(paths.every((p) => /^\/lab\/(?:assets\/.*|[\w-]+\.png)?$/.test(p))).toBe(true);
});
