// Exercise the deployed request handlers without network access or provider credentials.
type Handler = (request: Request) => Promise<Response>;
function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
Deno.test(
  "Checkout, signed webhook, and queued delivery via simulated providers",
  async () => {
    const originalServe = Object.getOwnPropertyDescriptor(Deno, "serve")!;
    const originalFetch = globalThis.fetch;
    const values = {
      SUPABASE_URL: "https://supabase.invalid",
      SUPABASE_SERVICE_ROLE_KEY: "local-test-service",
      PAYSTACK_SECRET_KEY: "local-test-paystack",
      DELIVERY_TOKEN: "local-delivery",
      TERMII_BASE_URL: "https://sms.invalid",
      TERMII_API_KEY: "local-sms",
      TERMII_SENDER_ID: "Test",
      RESEND_API_KEY: "local-email",
      RESEND_FROM: "test@example.invalid",
    };
    const prior = Object.fromEntries(
      Object.keys(values).map((key) => [key, Deno.env.get(key)]),
    );
    for (const [key, value] of Object.entries(values)) Deno.env.set(key, value);
    const handlers = new Map<string, Handler>();
    let received: Handler | undefined;
    const reference = "40000000-0000-4000-8000-000000000004";
    const events: string[] = [];
    const updates: Record<string, unknown>[] = [];
    try {
      Object.defineProperty(Deno, "serve", {
        configurable: true,
        value: (handler: Handler) => {
          received = handler;
        },
      });
      for (const name of [
        "booking-payment",
        "paystack-webhook",
        "deliver-notices",
        "send-sms",
        "send-email",
      ]) {
        await import("../functions/" + name + "/index.ts");
        check(received, "Function did not register: " + name);
        handlers.set(name, received);
        received = undefined;
      }
      globalThis.fetch = async (input, init) => {
        const req = new Request(input, init),
          url = new URL(req.url);
        const body = req.method === "GET" ? {} : await req.json();
        const endpoint = req.method + " " + url.hostname + url.pathname;
        events.push(endpoint);
        if (url.pathname === "/auth/v1/user")
          return Response.json({
            id: reference,
            email: "patient@example.invalid",
            aud: "authenticated",
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
          });
        if (url.pathname.endsWith("/rpc/begin_booking_checkout"))
          return Response.json({
            amount_kobo: 1000000,
            reference,
            access_code: null,
          });
        if (url.pathname === "/transaction/initialize") {
          check(
            body.amount === 1000000 && body.reference === reference,
            "Paystack initialization used the wrong quote",
          );
          return Response.json({
            status: true,
            data: { access_code: "simulated-access" },
          });
        }
        if (url.pathname.endsWith("/booking_checkouts")) {
          if (req.method === "PATCH") {
            check(
              body.access_code === "simulated-access",
              "Missing stored access code",
            );
            return new Response(null, { status: 204 });
          }
          return Response.json([{ state: "pending", amount_kobo: 1000000 }]);
        }
        if (url.pathname.startsWith("/transaction/verify/"))
          return Response.json({
            status: true,
            data: {
              reference,
              status: "success",
              currency: "NGN",
              amount: 1000000,
            },
          });
        if (url.pathname.endsWith("/rpc/settle_booking_checkout")) {
          check(
            body.ref === reference &&
              body.paid_amount === 1000000 &&
              body.paid_currency === "NGN" &&
              body.succeeded === true,
            "Invalid settlement",
          );
          return Response.json({
            state: "completed",
            appointment_id: "appointment-test",
            amount_kobo: 1000000,
          });
        }
        if (url.pathname.endsWith("/rpc/claim_notices"))
          return Response.json(
            ["sms", "email"].map((channel, index) => ({
              id: index + 1,
              channel,
              recipient: index ? "patient@example.invalid" : "08000000000",
              subject: "Booking confirmed",
              message: "Example <clinic>",
              lease: reference,
              attempts: 1,
            })),
          );
        if (url.hostname === "sms.invalid") {
          check(body.to === "2348000000000", "SMS phone normalization failed");
          return Response.json({ message_id: "simulated-message" });
        }
        if (url.hostname === "api.resend.com") {
          check(
            req.headers.get("Idempotency-Key") === "hp-notice-2" &&
              body.html.includes("&lt;clinic&gt;"),
            "Email rendering or idempotency failed",
          );
          return Response.json({ id: "simulated-email" });
        }
        if (url.pathname.endsWith("/notification_outbox")) {
          check(
            url.searchParams.get("lease") === "eq." + reference,
            "Missing lease check",
          );
          updates.push(body);
          return new Response(null, { status: 204 });
        }
        throw new Error("Unexpected HTTP call: " + endpoint);
      };
      const invoke = (
        name: string,
        body: unknown,
        headers: Record<string, string> = {},
      ) =>
        handlers.get(name)!(
          new Request("https://functions.invalid/" + name, {
            method: "POST",
            headers,
            body: JSON.stringify(body),
          }),
        );
      const checkout = await invoke(
        "booking-payment",
        {
          slotId: 1,
          clinicId: 1,
          serviceType: "general_practitioner",
          expectedAmount: 10000,
        },
        { Authorization: "Bearer local-patient" },
      );
      check(
        checkout.ok &&
          (await checkout.json()).accessCode === "simulated-access",
        "Checkout initiation failed",
      );
      const verified = await invoke(
        "booking-payment",
        { action: "verify", reference },
        { Authorization: "Bearer local-patient" },
      );
      check(
        verified.ok &&
          (await verified.json()).appointmentId === "appointment-test",
        "Receipt verification failed",
      );
      const event = {
        event: "charge.success",
        data: { reference, amount: 1000000, currency: "NGN" },
      };
      const enc = new TextEncoder(),
        key = await crypto.subtle.importKey(
          "raw",
          enc.encode(values.PAYSTACK_SECRET_KEY),
          { name: "HMAC", hash: "SHA-512" },
          false,
          ["sign"],
        );
      const signature = Array.from(
        new Uint8Array(
          await crypto.subtle.sign(
            "HMAC",
            key,
            enc.encode(JSON.stringify(event)),
          ),
        ),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
      check(
        (
          await invoke("paystack-webhook", event, {
            "x-paystack-signature": signature,
          })
        ).ok,
        "Signed webhook failed",
      );
      check(
        (await invoke("paystack-webhook", event)).status === 401,
        "Unsigned event accepted",
      );
      check(
        events.filter((s) => s.endsWith("/rpc/settle_booking_checkout"))
          .length === 2,
        "Unexpected settlement count",
      );
      for (const name of ["send-email", "send-sms", "deliver-notices"])
        check(
          (await invoke(name, {})).status === 403,
          "Unauthorized delivery accepted",
        );
      check(
        (
          await invoke(
            "deliver-notices",
            {},
            { Authorization: "Bearer local-delivery" },
          )
        ).ok,
        "Dispatch failed",
      );
      check(
        updates.length === 2 &&
          updates.every((u) => u.sent_at && u.lease === null),
        "Delivery acknowledgements missing",
      );
    } finally {
      Object.defineProperty(Deno, "serve", originalServe);
      globalThis.fetch = originalFetch;
      for (const [key, value] of Object.entries(prior)) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
    }
  },
);
