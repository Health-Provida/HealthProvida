import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  let verified = false;
  await page.route("**/functions/v1/imaging-access", (route) => {
    const { action, code } = route.request().postDataJSON();
    if (action === "verify") verified = code === "123456";
    return route.fulfill({ json: { ok: verified } });
  });
});
// Exercise the built SPA without creating accounts or medical records in a hosted project.
test("imaging-center login, protected deep links, and catalogue persistence", async ({ page }) => {
  test.setTimeout(120000);
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "owner@example.invalid",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const services: object[] = [];
  let role = "Provider Owner";
  await page.route("**/auth/v1/**", (route) =>
    route.fulfill({
      json: {
        access_token: "fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user,
      },
    }),
  );
  await page.route("**/rest/v1/**", async (route) => {
    const request = route.request();
    const table = new URL(request.url()).pathname.split("/").pop();
    if (table === "imaging_centers")
      return route.fulfill({
        json: [
          {
            clinic_id: 1,
            paused: false,
            hours: {},
            clinics: {
              practitioner_name: "Test center",
              verification: "pending",
            },
          },
        ],
      });
    if (table === "imaging_role") return route.fulfill({ json: role });
    if (table === "imaging_services") {
      if (request.method() === "POST") {
        const service = {
          ...request.postDataJSON(),
          id: "service-1",
          active: true,
        };
        services.push(service);
        return route.fulfill({ json: service });
      }
      return route.fulfill({ json: services });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/imaging-center/services");
  await expect(page).toHaveURL(/imaging-center\/login$/);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("isolated-browser-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email code").fill("654321");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("alert")).toContainText("Check your code");
  await expect(page.getByRole("button", { name: "Add service" })).toHaveCount(0);
  await page.getByLabel("Email code").fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page).toHaveURL(/imaging-center\/services$/);
  await page.getByRole("button", { name: "Add service" }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of Object.entries({
    "Service name": "Scan test",
    Category: "MRI",
    Location: "Main",
    Price: "100",
    "Result turnaround": "1 day",
  })) {
    await dialog.getByLabel(label).fill(value);
  }
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Scan test")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Scan test")).toBeVisible();
  for (const [path, name] of Object.entries({
    dashboard: "Overview",
    appointments: "Appointments",
    orders: "Imaging Orders",
    schedule: "Schedule & Availability",
    services: "Services & Pricing",
    payments: "Payments & Payouts",
    performance: "Performance",
    reviews: "Reviews",
    profile: "Center Profile",
    verification: "Verification",
    team: "Team & Staff",
    settings: "Settings",
    support: "Help & Support",
  })) {
    await page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".page-body h1")).toBeVisible();
    await expect(page).toHaveURL(new RegExp("/imaging-center/" + path + "$"));
  }
  role = "Front Desk";
  await page.goto("/imaging-center/orders");
  await expect(page).toHaveURL(/imaging-center\/dashboard$/);
  await expect(page.getByRole("button", { name: "Imaging Orders" })).toHaveCount(0);
  await page.goto("/imaging-center/payments");
  await expect(page).toHaveURL(/imaging-center\/dashboard$/);
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.context().setOffline(false);
  expect(failures).toEqual([]);
});

test("imaging-center refreshes the live queue and gates scans on patient check-in", async ({
  page,
}) => {
  test.setTimeout(90000);
  let checkedIn = false;
  let visible = false;
  let status = "Accepted";
  const transitions: string[] = [];
  await page.route("**/auth/v1/**", (route) =>
    route.fulfill({
      json: {
        access_token: "fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          id: "00000000-0000-4000-8000-000000000002",
          email: "staff@example.invalid",
          role: "authenticated",
          app_metadata: {},
          user_metadata: {},
        },
      },
    }),
  );
  await page.route("**/rest/v1/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    switch (url.pathname.split("/").pop()) {
      case "imaging_centers":
        return route.fulfill({
          json: [
            {
              clinic_id: 1,
              paused: false,
              hours: {},
              clinics: { practitioner_name: "Test center" },
            },
          ],
        });
      case "imaging_role":
        return route.fulfill({ json: "Imaging Staff" });
      case "imaging_appointments": {
        const time = new Date().toISOString();
        const order = {
          id: "order-01",
          appointment_id: "book-001",
          created_at: time,
          status,
          result_path: null,
        };
        const booking = {
          id: "book-001",
          patient: "Synthetic case",
          code: "TEST01",
          service: "Test scan",
          location: "Main",
          starts_at: time,
          turnaround: "Same day",
          payment: "Pending",
          hmo: "—",
          status: checkedIn ? "Checked in" : "Confirmed",
          imaging_orders: [order],
        };
        return route.fulfill({ json: visible ? [booking] : [] });
      }
      case "imaging_advance": {
        const body = req.postDataJSON();
        transitions.push(body.next_status);
        status = body.next_status;
        return route.fulfill({ status: 204 });
      }
      default:
        return route.fulfill({ json: [] });
    }
  });
  await page.goto("/imaging-center/orders");
  await page.getByLabel("Email").fill("staff@example.invalid");
  await page.getByLabel("Password").fill("isolated-test-only");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.locator(".page-body h1")).toHaveText("Imaging orders");
  const order = page.locator("tbody tr").filter({ hasText: "Synthetic case" });
  await expect(order).toHaveCount(0);
  visible = true;
  const scan = order.getByRole("button", {
    name: "Scan performed",
    exact: true,
  });
  await expect(scan).toBeDisabled({ timeout: 20000 });
  await order.getByRole("button", { name: "order-01" }).click();
  const detail = page.getByRole("dialog");
  const action = detail.getByRole("button", { name: "Record scan performed" });
  await expect(action).toBeDisabled();
  await expect(detail).toContainText("Awaiting patient check-in");
  checkedIn = true;
  await expect(action).toBeEnabled({ timeout: 20000 });
  await action.click();
  await expect(order.locator(".status-badge")).toHaveText("Scan performed");
  await order.getByRole("button", { name: "Start processing" }).click();
  await expect(order.getByRole("button", { name: "Upload result" })).toBeVisible();
  expect(transitions).toEqual(["Scan performed", "Processing"]);
});

test("mobile install scope, offline deep links and static-only storage", async ({
  page,
  context,
}) => {
  test.skip(!!process.env.E2E_BASE_URL, "Local build only");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/imaging-center/");
  const manifest = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const m = await fetch(document.querySelector<HTMLLinkElement>("link[rel=manifest]")!.href);
    const assets = await Promise.all(
      (await caches.keys())
        .filter((k) => k.startsWith("hp-imaging-"))
        .map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)),
    );
    return { scope: new URL(reg.scope).pathname, data: await m.json(), assets: assets.flat() };
  });
  expect(manifest.scope).toBe("/imaging-center/");
  expect(manifest.data.display).toBe("standalone");
  expect(manifest.assets.length).toBeGreaterThan(4);
  for (const url of manifest.assets)
    expect(new URL(url).pathname).toMatch(
      /^\/imaging-center\/(assets\/|[^/]+\.(png|webmanifest|html)$)/,
    );
  await context.setOffline(true);
  await page.goto("/imaging-center/orders");
  await expect(page.getByLabel("Password")).toBeVisible();
  await context.setOffline(false);
});

test("failed email delivery blocks payments until retry and exports only the chosen payer", async ({
  page,
}) => {
  test.setTimeout(90000);
  let emailAvailable = false;
  let financialReads = 0;
  const user = {
    id: "00000000-0000-4000-8000-000000000003",
    email: "finance@example.invalid",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  await page.route("**/auth/v1/**", (route) =>
    route.fulfill({
      json: {
        access_token: "fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user,
      },
    }),
  );
  await page.route("**/functions/v1/imaging-access", (route) => {
    if (route.request().postDataJSON().action !== "send") return route.fallback();
    return emailAvailable
      ? route.fulfill({ json: { sent: true } })
      : route.fulfill({ status: 503, json: { error: "Email delivery unavailable" } });
  });
  await page.route("**/functions/v1/imaging-tools", (route) => route.fulfill({ json: {} }));
  const created = new Date().toISOString();
  const scans = ["HMO", "Paid"].map((payment, index) => ({
    id: "booking-" + index,
    payment,
    code: index ? "CD1234" : "AB1234",
    hmo: "Plan A",
    eligibility: "Approved",
    status: "Cancelled",
    service: "Scan test",
    patient: "Test",
    location: "Main",
    starts_at: created,
  }));
  await page.route("**/rest/v1/**", (route) => {
    const table = new URL(route.request().url()).pathname.split("/").pop();
    if (table === "imaging_role") return route.fulfill({ json: "Provider Owner" });
    if (table === "imaging_centers")
      return route.fulfill({
        json: [{ clinic_id: 1, hours: {}, clinics: { practitioner_name: "Test center" } }],
      });
    if (table === "imaging_appointments") return route.fulfill({ json: scans });
    if (table === "imaging_transactions") {
      financialReads++;
      return route.fulfill({
        json: scans.map(({ id, code }) => ({
          id: "payment-" + id,
          reference: "ref-" + code,
          appointment_id: id,
          amount: 10000,
          status: "Refund pending",
          refund_amount: 2500,
          created_at: created,
        })),
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/imaging-center/payments");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("isolated-browser-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Email delivery unavailable");
  await expect(page.getByLabel("Email code")).toHaveCount(0);
  expect(financialReads).toBe(0);
  emailAvailable = true;
  await page.getByRole("button", { name: "Retry" }).click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByText("ref-CD1234")).toBeVisible();
  await page.getByLabel("Funding source").selectOption({ label: "Approved HMO · Plan A" });
  await expect(page.getByText("ref-AB1234")).toBeVisible();
  await expect(page.getByText("ref-CD1234")).toHaveCount(0);
  await expect(page.locator(".simple-grid").first()).toContainText("2,500");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloading;
  const stream = await download.createReadStream();
  let csv = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) csv += chunk;
  expect(csv).toContain("Approved HMO · Plan A");
  expect(csv).toContain("ref-AB1234");
  expect(csv).not.toContain("ref-CD1234");
});
