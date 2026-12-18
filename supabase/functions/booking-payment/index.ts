import { cors, db, json, paystack, settle } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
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
    const imaging =
      body.action === "verify"
        ? String(body.reference).startsWith("IMG-")
        : body.serviceType === "imaging";
    const table = imaging ? "imaging_checkouts" : "booking_checkouts";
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
      const tx = await paystack(
        "/transaction/verify/" + encodeURIComponent(body.reference),
      );
      if (
        tx.reference !== body.reference ||
        !["success", "failed"].includes(tx.status)
      )
        return json({ state: "pending" });
      return json(
        await settle(
          tx.reference,
          tx.amount,
          tx.currency,
          tx.status === "success",
        ),
      );
    }
    if (
      !Number.isSafeInteger(Math.round(body.expectedAmount * 100)) ||
      !(body.expectedAmount > 0)
    )
      return json({ error: "Invalid booking quote" }, 400);
    const { data: c, error: holdError } = await client
      .rpc(
        imaging ? "begin_imaging_checkout" : "begin_booking_checkout",
        imaging
          ? {
              patient_key: user.id,
              patient_name: body.patientName,
              service_key: body.serviceId,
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
    return json({ accessCode, reference: c.reference });
  } catch {
    return json(
      {
        error:
          "Checkout unavailable. If you have paid, check your appointments before trying again.",
      },
      502,
    );
  }
});
