import { expect, test } from "@playwright/test";

// Exercise the built SPA without creating accounts or medical records in a hosted project.
test("imaging-center login, protected deep links, and catalogue persistence", async ({
  page,
}) => {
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
              practitioner_name: "Test centre",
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
    profile: "Centre Profile",
    verification: "Verification",
    team: "Team & Staff",
    settings: "Settings",
    support: "Help & Support",
  })) {
    await page
      .getByRole("navigation")
      .getByRole("button", { name, exact: true })
      .click();
    await expect(page.locator(".page-body h1")).toBeVisible();
    await expect(page).toHaveURL(new RegExp("/imaging-center/" + path + "$"));
  }
  role = "Front Desk";
  await page.goto("/imaging-center/orders");
  await expect(page).toHaveURL(/imaging-center\/dashboard$/);
  await expect(
    page.getByRole("button", { name: "Imaging Orders" }),
  ).toHaveCount(0);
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
              clinics: { practitioner_name: "Test centre" },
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
  await expect(
    order.getByRole("button", { name: "Upload result" }),
  ).toBeVisible();
  expect(transitions).toEqual(["Scan performed", "Processing"]);
});
