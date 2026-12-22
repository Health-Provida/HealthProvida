import {
  cors,
  db,
  env,
  json,
  paystack,
  settle,
  PaymentProviderError,
} from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let test = false;
  try {
    const client = db();
    const {
      data: { user },
      error,
    } = await client.auth.getUser(
      (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, ""),
    );
    if (error || !user?.email) return json({ error: "Sign in to book" }, 401);
    const body = await req.json();
    // Automated checkout tests must fail before reserving a slot on live keys.
    if (body.testModeOnly === true && !env("PAYSTACK_SECRET_KEY").startsWith("sk_test_"))
      return json({ error: "Paystack test mode is required." }, 409);
    test = body.testModeOnly === true;
    const imaging =
      body.action === "verify"
        ? String(body.reference).startsWith("IMG-")
        : body.serviceType === "imaging";
    const lab =
      body.action === "verify"
        ? String(body.reference).startsWith("LAB-")
        : body.serviceType === "lab";
    if (body.serviceType === "laboratory")
      return json({ error: "Choose a collection branch in Laboratories." }, 409);
    const table = lab ? "lab_checkouts" : imaging ? "imaging_checkouts" : "booking_checkouts";
    if (body.action === "verify") {
      const { data: c } = await client
        .from(table)
        .select("state,appointment_id,amount_kobo")
        .eq("reference", body.reference)
        .eq("patient_id", user.id)
        .maybeSingle();
      if (!c) return json({ error: "Unknown checkout" }, 404);
      if (c.state === "completed")
        return json({
          state: c.state,
          reference: body.reference,
          appointmentId: c.appointment_id,
          amount: c.amount_kobo / 100,
        });
      const tx = await paystack("/transaction/verify/" + encodeURIComponent(body.reference));
      if (tx.reference !== body.reference || !["success", "failed"].includes(tx.status))
        return json({ state: "pending" });
      return json(await settle(tx.reference, tx.amount, tx.currency, tx.status === "success"));
    }
    if (!Number.isSafeInteger(Math.round(body.expectedAmount * 100)) || !(body.expectedAmount > 0))
      return json({ error: "Invalid booking quote" }, 400);
    const { data: c, error: holdError } = await client
      .rpc(
        lab ? "begin_lab_checkout" : imaging ? "begin_imaging_checkout" : "begin_booking_checkout",
        lab
          ? {
              patient_key: user.id,
              visit_id: body.visitId,
              expected_kobo: Math.round(body.expectedAmount * 100),
            }
          : imaging
            ? {
                patient_key: user.id,
                patient_name: body.patientName,
                service_key: body.serviceId,
                request_key: body.requestId ?? null,
                attribution: body.source ?? "directory",
                slot: body.startsAt,
                expected_kobo: Math.round(body.expectedAmount * 100),
              }
            : {
                patient: user.id,
                slot_key: body.slotId,
                clinic_key: body.clinicId,
                kind: body.serviceType,
                test_key: body.labTestId ?? null,
                booking_notes: body.notes ?? "",
                expected_kobo: Math.round(body.expectedAmount * 100),
              },
      )
      .single<{
        amount_kobo: number;
        reference: string;
        access_code: string | null;
        expires_at: string;
      }>();
    if (holdError)
      return json(
        {
          error: imaging
            ? "The time or price has changed. Select an available scan time."
            : "This booking is unavailable. Refresh the available dates.",
        },
        409,
      );
    if (Math.round(body.expectedAmount * 100) !== c.amount_kobo)
      return json({ error: "Pricing changed. Refresh before checkout." }, 409);
    let accessCode = c.access_code;
    if (!accessCode) {
      const tx = await paystack("/transaction/initialize", {
        email: user.email,
        amount: c.amount_kobo,
        currency: "NGN",
        reference: c.reference,
      });
      accessCode = tx.access_code;
      const { error } = await client
        .from(table)
        .update({ access_code: accessCode })
        .eq("reference", c.reference);
      if (error) throw error;
    }
    return json({
      accessCode,
      reference: c.reference,
      expiresAt: c.expires_at,
      total: c.amount_kobo / 100,
    });
  } catch (error) {
    if (test && error instanceof PaymentProviderError)
      return json(
        { error: "Paystack test checkout failed", status: error.status, code: error.code },
        502,
      );
    if (test)
      return json(
        {
          error: "Test checkout failed",
          stage: error instanceof TypeError ? "transport" : "server",
        },
        502,
      );
    return json(
      {
        error:
          "Checkout unavailable. If you have paid, check your appointments before trying again.",
      },
      502,
    );
  }
});
