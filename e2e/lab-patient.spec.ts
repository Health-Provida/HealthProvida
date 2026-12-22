import { test, expect } from "@playwright/test";
test("patient compares branch tests, confirms one home fee and sees the request in appointments", async ({
  page,
}) => {
  const user = {
    id: "91dc5b65-1af7-417d-baa4-303f760ec2aa",
    email: "patient@example.test",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
  };
  const terms = {
    org: 1,
    lab: "Central Laboratory",
    site: "Main",
    branch: 11,
    address: "Ikeja",
    method: "home",
    mode: "request",
    fee: 500,
    areas: ["Ikeja"],
    margin: 100,
    price: 1000,
    total: 1100,
    sample: "Blood",
    turnaround: 12,
    price_type: "fixed",
    synonyms: [],
    preparation: "Check with lab",
    category: "Lab",
    promotion: "campaign",
  };
  const services = Array.from({ length: 6 }, (_, i) => ({
    ...terms,
    test: i + 1,
    name: "Test " + (i + 1),
    local_name: "Test " + (i + 1),
  }));
  const start = "2090-12-27T09:00:00.000Z";
  const quote = {
    lines: services.slice(0, 2),
    total: 2700,
    fee: 500,
    margin: 200,
    minutes: 120,
    request: true,
  };
  let booked = false;
  await page.route("https://**/*", async (route) => {
    const request = route.request();
    const key = new URL(request.url()).pathname.split("/").pop();
    const ok = (json: unknown) => route.fulfill({ json });
    if (key === "otp") return ok({});
    if (key === "verify" || key === "token")
      return ok({
        access_token: "test",
        refresh_token: "test",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    if (key === "user") return ok(user);
    if (key === "profiles")
      return ok({ ...user, full_name: "Test Patient", role: "patient", status: "active" });
    if (key === "lab_badge") return ok(true);
    if (key === "lab_directory") return ok(services);
    if (key === "lab_slots") return ok({ quote, slots: [start] });
    if (key === "lab_reserve") {
      expect(request.postDataJSON()).toMatchObject({
        site: 11,
        items: [1, 2],
        kind: "home",
        district: "Ikeja",
        expected: { fee: 500, total: 2700 },
        attribution: "poster",
      });
      booked = true;
      return ok("visit");
    }
    if (key === "my_lab_visits")
      return ok(
        booked
          ? [
              {
                id: "visit",
                ...terms,
                quote,
                path: "Request",
                payment: "Unpaid",
                state: "Requested",
                starts: start,
                ends: "2090-12-27T11:00:00Z",
              },
            ]
          : [],
      );
    if (request.url().includes("/rest/v1/")) return ok([]);
    return route.abort();
  });
  await page.goto("/laboratories?source=poster");
  await expect(page.getByText("Promoted", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Add test" }).first().click();
  await page.getByRole("button", { name: "Add test" }).first().click();
  await expect(page.getByText(/Estimated total · ₦2,700/)).toBeVisible();
  await page.getByLabel("Preferred date").fill("2090-12-27");
  await page.getByText("Sign in to book", { exact: true }).click();
  await page.getByPlaceholder("you@example.com").fill(user.email);
  await page.waitForTimeout(3100);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator('input[inputmode="numeric"]').first().pressSequentially("123456");
  await expect(page.getByLabel("Preferred date")).toHaveValue("2090-12-27");
  await expect(page.getByRole("link", { name: "Lab dashboard" }).first()).toHaveAttribute(
    "href",
    /\/lab\/dashboard$/,
  );
  await page.getByLabel("Collection address").fill("1 Test Road");
  await page.getByLabel("Preferred window").selectOption(start);
  await page.getByText("Send booking request").click();
  await expect(page.getByText(/Request · Home collection · Requested/)).toBeVisible();
  expect(booked).toBeTruthy();
});
