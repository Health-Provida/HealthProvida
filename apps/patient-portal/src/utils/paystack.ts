import { supabase } from "./supabase";

async function paymentRequest(body: Record<string, unknown>) {
  if (!supabase) throw new Error("Checkout is unavailable.");
  const { data, error } = await supabase.functions.invoke("booking-payment", {
    body,
  });
  if (error || data?.error) {
    const message = await error?.context?.json?.().catch(() => null);
    throw new Error(
      data?.error ||
        message?.error ||
        "Checkout unavailable. Check your appointments if you already paid.",
    );
  }
  return data;
}

export async function processPayment(amount: number, booking: any) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in before starting checkout.");
  const { default: Paystack } = await import("@paystack/inline-js");
  const { accessCode, reference } = await paymentRequest({
    slotId: booking.selectedSlot.id,
    clinicId: booking.clinicId,
    serviceType: booking.serviceType,
    labTestId: booking.labTestId,
    expectedAmount: amount,
    notes: [booking.serviceType, booking.specialistType, booking.symptoms]
      .filter(Boolean)
      .join(" | "),
  });
  await new Promise<void>((resolve, reject) =>
    new Paystack().resumeTransaction(accessCode, {
      onSuccess: () => resolve(),
      onCancel: () =>
        reject(
          new Error(
            "Checkout closed. You can resume this slot during its 20-minute hold.",
          ),
        ),
      onError: () => reject(new Error("Payment could not be completed.")),
    }),
  );
  const receipt = await paymentRequest({ action: "verify", reference });
  if (receipt.state !== "completed")
    throw new Error(
      "Your payment is awaiting reconciliation. Keep reference " +
        reference +
        " and check your appointments before paying again.",
    );
  return {
    success: true,
    transactionId: reference,
    appointmentId: receipt.appointmentId,
    amount: receipt.amount,
    status: "completed",
    patientId: user.id,
  };
}
