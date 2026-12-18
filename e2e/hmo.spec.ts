import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const fixture = require("../supabase/tests/hmo-fixture.cjs");

test("hmo login, MFA, reports, support and consented bookings", async ({
  page,
}) => {
  test.skip(!!process.env.E2E_BASE_URL, "Run only against local preview");
  test.setTimeout(240000);
  const { db, run, uid } = await fixture();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const user = {
    id: uid(1),
    email: "1@example.invalid",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    factors: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        factor_type: "totp",
        status: "verified",
      },
    ],
  };
  const encode = (obj: object) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const session = (aal: string) => ({
    user,
    token_type: "bearer",
    refresh_token: "test-session",
    expires_in: 3600,
    access_token: [
      encode({ alg: "HS256", typ: "JWT" }),
      encode({ aal, sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
      encode({ fixture: true }),
    ].join("."),
  });
  await page.route("**/auth/v1/**", async (route) => {
    const method = new URL(route.request().url()).pathname.split("/").pop();
    if (method === "user") return route.fulfill({ json: user });
    if (method === "challenge")
      return route.fulfill({ json: { id: "challenge" } });
    if (method === "logout") return route.fulfill({ status: 204 });
    if (method === "verify") return route.fulfill({ json: session("aal2") });
    if (method === "token") return route.fulfill({ json: session("aal1") });
    return route.fulfill({ status: 400 });
  });
  await page.route("**/rest/v1/**", async (route) => {
    const req = route.request();
    const proc = new URL(req.url()).pathname.split("/").pop();
    const params = req.postDataJSON() ?? {};
    const aal = JSON.parse(
      Buffer.from(
        req.headers().authorization.split(".")[1],
        "base64url",
      ).toString(),
    ).aal;
    const calls: Record<string, [string, unknown[]]> = {
      hmo_can_sign_in: ["select hmo_can_sign_in() as result", []],
      hmo_workspace: [
        "select hmo_workspace($1,$2,$3) as result",
        [params.p_start, params.p_end, params.p_reference],
      ],
      hmo_update_profile: [
        "select hmo_update_profile($1,$2) as result",
        [params.p_name, params.p_title],
      ],
      hmo_contact_support: [
        "select hmo_contact_support($1,$2) as result",
        [params.p_subject, params.p_message],
      ],
    };
    if (!proc || !calls[proc]) return route.fulfill({ status: 404 });
    const [sql, args] = calls[proc];
    try {
      const result = await run(1, sql, args, aal);
      return route.fulfill({ json: result ?? {} });
    } catch (error) {
      errors.push(String(error));
      return route.fulfill({ status: 403 });
    }
  });
  try {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/hmo/");
    await expect(page).toHaveURL(/\/hmo\/login$/);
    await page.locator('[name="email"]').fill(user.email);
    await page.locator('input[name="password"]').fill("browser-fixture");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByLabel("6-digit verification code").fill("123456");
    await page.getByRole("button", { name: "Verify and continue" }).click();
    const nav = page.getByRole("navigation");
    const visit = (name: string) =>
      nav.getByRole("link", { name, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Good .*User/ }),
    ).toBeVisible();
    await expect(page.getByText("MBR-•••1021")).toBeVisible();
    await expect(page.getByText(/1022|PRIVATE NOTES/)).toHaveCount(0);
    await page.screenshot({ path: "test-results/hmo-overview.png" });
    await visit("Member bookings");
    await page.getByRole("searchbox").fill("missing");
    await expect(page.getByText(/No matching records/)).toBeVisible();
    await page.getByText("Clear filters").click();
    await page.getByText("View details").click();
    await page.reload();
    await page.getByText("View eligibility details").click();
    await expect(page.getByText("Verification record")).toBeVisible();
    await visit("Eligibility");
    await expect(page.getByText("MBR-•••1021")).toBeVisible();
    await visit("Provider network");
    await page.getByText("View details").click();
    await expect(page.getByText("General practice")).toBeVisible();
    await visit("Plans & coverage");
    await page.getByText("View plan", { exact: true }).click();
    await expect(page.getByText("Consultations")).toBeVisible();
    await visit("Provider performance");
    await expect(page.getByText("Provider activity")).toBeVisible();
    await visit("Reports");
    await page.getByText("View report", { exact: true }).first().click();
    await expect(page.getByText("1. Executive summary")).toBeVisible();
    for (const format of ["CSV", "PDF"]) {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export " + format }).click();
      const file = await download;
      const body = await readFile(await file.path(), "utf8");
      expect(body).toContain(format === "CSV" ? "Cedar Test Centre" : "%PDF");
      expect(body).not.toContain("MBR-");
    }
    await visit("Settings");
    await page.getByLabel("Job title").fill("Network manager");
    await page.getByText("Save changes").click();
    await expect(page.getByText("Profile saved.")).toBeVisible();
    await visit("Help & support");
    await page.getByLabel("Subject").fill("Plan question");
    await page.getByLabel("Message", { exact: true }).fill("Test enquiry");
    await page.getByText("Send message").click();
    await expect(page.getByText(/enquiry was sent/)).toBeVisible();
    await page.setViewportSize({ width: 375, height: 820 });
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: "Overview" })
      .click();
    await expect(page.getByText("Appointment outcomes")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
    await page.getByLabel("Account menu").click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/hmo\/login$/);
    expect(errors).toEqual([]);
  } finally {
    await db.close();
  }
});
