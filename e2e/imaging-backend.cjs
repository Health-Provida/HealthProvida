// Local adapters for the Supabase edge runtime, PostgREST and Paystack test checkout.
// Run the actual Edge Function code, calendar, payment RPCs and RLS policies in isolation.
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("../apps/patient-portal/node_modules/typescript");
const supabase = require("../apps/patient-portal/node_modules/@supabase/supabase-js");
const fixture = require("../supabase/tests/imaging-fixture.cjs");

function edgeModule(path, services, fetch, sdk) {
  const source = fs.readFileSync("supabase/functions/" + path + ".ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    Response,
    fetch,
    crypto,
    TextEncoder,
    TextDecoder,
    AbortSignal,
    URL,
    require: (name) => (name.startsWith("npm:") ? sdk : services),
    Deno: {
      env: {
        get: (key) => (key === "SUPABASE_URL" ? "https://test.invalid" : "fixture"),
      },
      serve: (handler) => {
        exports.handler = handler;
      },
    },
  });
  return exports;
}

module.exports = async function backend() {
  const db = await fixture();
  await db.exec(`insert into imaging_services(clinic_id,name,category,location,price,duration,turnaround,confirmed)
    values(1,'Brain MRI','MRI','Main',12500.50,30,'1 day',true)`);
  const id = (n) => "00000000-0000-0000-0000-00000000000" + n;
  const user = (n) => ({
    id: id(n),
    email: n + "@example.invalid",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
  });
  const query = (n, sql, args = []) =>
    db.transaction(async (tx) => {
      if (n) {
        await tx.exec("set local role authenticated");
        await tx.query("select set_config('app.uid',$1,true)", [id(n)]);
      } else await tx.exec("set local role service_role");
      return (await tx.query(sql, args)).rows;
    });

  let charge;
  let initialized = 0;
  async function fetch(url, options) {
    const path = new URL(url).pathname.split("/").pop();
    const body = options?.body ? JSON.parse(options.body) : {};
    const ok = (data) => Response.json(data);
    switch (path) {
      case "user":
        return ok(user(3));
      case "begin_imaging_checkout":
        return ok(
          (
            await query(0, "select * from begin_imaging_checkout($1,$2,$3,$4,$5,$6,$7)", [
              body.patient_key,
              body.patient_name,
              body.service_key,
              body.slot,
              body.expected_kobo,
              body.attribution,
              body.request_key,
            ])
          )[0],
        );
      case "initialize":
        initialized++;
        charge = body;
        return ok({ status: true, data: { access_code: "fixture-checkout" } });
      case "imaging_checkouts": {
        const params = new URL(url).searchParams;
        const ref = params.get("reference").slice(3);
        if (options.method === "PATCH") {
          await query(0, "update imaging_checkouts set access_code=$1 where reference=$2", [
            body.access_code,
            ref,
          ]);
          return new Response(null, { status: 204 });
        }
        return ok(
          await query(0, "select * from imaging_checkouts where reference=$1 and patient_id=$2", [
            ref,
            params.get("patient_id").slice(3),
          ]),
        );
      }
      case "settle_imaging_checkout":
        return ok(
          (
            await query(0, "select * from settle_imaging_checkout($1,$2,$3,$4)", [
              body.ref,
              body.paid_amount,
              body.paid_currency,
              body.succeeded,
            ])
          )[0],
        );
      default:
        if (charge && path === charge.reference)
          return ok({ status: true, data: { ...charge, status: "success" } });
        throw Error("Unexpected payment request " + path);
    }
  }
  // Use the in-memory transport for the SDK as well as Paystack.
  const sdk = Object.create(supabase);
  Object.defineProperty(sdk, "createClient", {
    value: (url, key, opts) => supabase.createClient(url, key, { ...opts, global: { fetch } }),
  });
  const services = edgeModule("_shared/services", null, fetch, sdk);
  const payment = edgeModule("booking-payment/index", services, fetch).handler;
  const webhook = edgeModule("paystack-webhook/index", services, fetch).handler;

  let report;
  const verified = new Set();
  let pin = false;
  async function route(r, n) {
    const request = r.request();
    const url = new URL(request.url());
    const table = url.pathname.split("/").pop();
    const reply = (json) => r.fulfill({ json });
    const body =
      request.postData() &&
      !url.pathname.includes("/storage/") &&
      !request.headers()["content-type"]?.includes("multipart")
        ? request.postDataJSON()
        : {};
    if (url.pathname.includes("/auth/v1/"))
      return reply(
        table === "user"
          ? user(n)
          : {
              access_token: "fixture",
              refresh_token: "fixture",
              expires_in: 3600,
              token_type: "bearer",
              user: user(n),
            },
      );
    if (table === "imaging-access") {
      if (body.action === "verify" && body.code === "123456") verified.add(n);
      return reply({ ok: verified.has(n) });
    }
    if (table === "imaging-tools" && body.action === "summary")
      return reply({
        bank: [],
        letters: [],
        margins: [],
        feedback: [],
        promotions: [],
        finance: [],
        funnel: [],
      });
    if (table === "imaging_badge") return reply(n === 1);
    if (table === "imaging-report") {
      if (request.headers()["content-type"]?.includes("multipart")) {
        if (n !== 1 || !verified.has(n)) return r.fulfill({ status: 403 });
        const data = await new Request(request.url(), {
          method: "POST",
          headers: request.headers(),
          body: request.postDataBuffer(),
        }).formData();
        const key = data.get("order"),
          name = "1/" + key + "/test.pdf";
        report = Buffer.from(await data.get("file").arrayBuffer());
        await db.transaction(async (tx) => {
          await tx.query("select set_config('app.uid',$1,true)", [id(n)]);
          await tx.query("insert into storage.objects values('imaging-results',$1,null)", [name]);
          await tx.query(
            "insert into imaging_private.reports(order_id,version,path,uploader,iv,digest) values($1,1,$2,$3,'fixture','fixture')",
            [key, name, id(n)],
          );
          await tx.query("select imaging_advance($1,'Result ready',$2)", [key, name]);
        });
        return reply({ ok: true });
      }
      const [row] = await query(n, "select * from my_imaging_scans() where report_id=$1", [
        body.order,
      ]);
      if (!row) return r.fulfill({ status: 403 });
      if (body.action === "send") {
        pin = true;
        return reply({ sent: true });
      }
      if (!pin || body.code !== "123456")
        return r.fulfill({ status: 403, json: { error: "Code required" } });
      pin = false;
      return r.fulfill({
        body: report,
        contentType: "application/octet-stream",
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (table === "booking-payment") {
      const response = await payment(
        new Request(request.url(), {
          method: "POST",
          headers: request.headers(),
          body: request.postData(),
        }),
      );
      return r.fulfill({
        status: response.status,
        json: await response.json(),
      });
    }
    if (url.pathname.includes("/storage/")) return r.fulfill({ status: 403 });
    switch (table) {
      case "profiles":
        return reply({ ...user(n), full_name: "Test Patient" });
      case "imaging_directory":
        return reply(await query(n, "select * from imaging_directory()"));
      case "imaging_requests":
        return reply(
          (await query(n, "select r from imaging_requests($1) r", [body.center_id])).map(
            (row) => row.r,
          ),
        );
      case "request_imaging_scan":
        return reply(
          (
            await query(n, "select request_imaging_scan($1,$2,$3,$4,$5,$6,$7) as id", [
              body.service_key,
              body.patient_name,
              body.requested_day,
              body.preferred_window,
              body.alternative_window,
              body.expected_kobo,
              body.attribution,
            ])
          )[0].id,
        );
      case "respond_imaging_request":
        await query(n, "select respond_imaging_request($1,$2,$3,$4)", [
          body.request_key,
          body.decision,
          body.proposed_start,
          body.decline_reason,
        ]);
        return reply(null);
      case "decide_imaging_request":
        await query(n, "select decide_imaging_request($1,$2)", [
          body.request_key,
          body.accept_time,
        ]);
        return reply(null);
      case "imaging_slots":
        return reply(
          await query(n, "select * from imaging_slots($1,$2)", [body.service_key, body.scan_day]),
        );
      case "imaging_change_slots":
        return reply(
          await query(n, "select * from imaging_change_slots($1,$2)", [
            body.booking_id,
            body.scan_day,
          ]),
        );
      case "change_my_imaging_scan":
        await query(n, "select change_my_imaging_scan($1,$2,$3,$4,$5)", [
          body.booking_id,
          body.current_code,
          body.reason,
          body.decision,
          body.new_slot,
        ]);
        return reply(null);
      case "my_imaging_scans":
        return reply(await query(n, "select * from my_imaging_scans()"));
      case "imaging_centers":
        return reply(
          (await query(n, "select * from imaging_centers")).map((row) => ({
            ...row,
            clinics: { practitioner_name: "Horizon Imaging" },
          })),
        );
      case "imaging_role":
        return reply((await query(n, "select imaging_role($1) as role", [body.center_id]))[0].role);
      case "imaging_services":
        return reply(await query(n, "select * from imaging_services"));
      case "imaging_transactions":
        return reply(await query(n, "select * from imaging_transactions"));
      case "imaging_appointments":
        return reply(
          await query(
            n,
            `select a.*,to_jsonb(o) imaging_orders
        from imaging_appointments a left join imaging_orders o on o.appointment_id=a.id`,
          ),
        );
      case "imaging_attendance":
        await query(n, "select imaging_attendance($1,$2,$3,$4,$5)", [
          body.booking_id,
          body.next_status,
          body.reason ?? null,
          body.pass_code,
          body.center_id,
        ]);
        return r.fulfill({ status: 204 });
      case "imaging_advance":
        await query(n, "select imaging_advance($1,$2,$3)", [
          body.order_key,
          body.next_status,
          body.report ?? null,
        ]);
        return r.fulfill({ status: 204 });
      default:
        return reply([]);
    }
  }
  return {
    db,
    webhook,
    charge: () => charge,
    initializations: () => initialized,
    async attach(page, n) {
      await page.route("**/*", async (r) => {
        const url = new URL(r.request().url());
        if (url.hostname === "127.0.0.1") return r.continue();
        if (url.hostname === "checkout.paystack.com") {
          return r.fulfill({
            contentType: "text/html",
            body: `<button onclick="parent.postMessage({event:'success',data:{status:'success'}},'*')">Test success</button><button onclick="parent.postMessage({event:'cancel'},'*')">Test cancel</button>
            <script>parent.postMessage({event:'loaded:checkout'},'*');parent.postMessage({event:'loaded:transaction'},'*')</script>`,
          });
        }
        if (!/^\/(auth|rest|functions|storage)\/v1\//.test(url.pathname)) return r.abort();
        return route(r, n);
      });
    },
  };
};
