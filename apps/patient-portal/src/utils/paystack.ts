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
  const receipt = await checkout({
    slotId: booking.selectedSlot.id,
    clinicId: booking.clinicId,
    serviceType: booking.serviceType,
    labTestId: booking.labTestId,
    expectedAmount: amount,
    notes: [booking.serviceType, booking.specialistType, booking.symptoms]
      .filter(Boolean)
      .join(" | "),
  });
  return {
    success: true,
    transactionId: receipt.reference,
    appointmentId: receipt.appointmentId,
    amount: receipt.amount,
    status: "completed",
    patientId: user.id,
  };
}

export function payForImaging(
  serviceId: string,
  startsAt: string,
  patientName: string,
  expectedAmount: number,
  source = "directory",
  onHold?: (until: string) => void,
  requestId?: string,
) {
  return checkout(
    {
      serviceType: "imaging",
      requestId,
      source,
      serviceId,
      startsAt,
      patientName,
      expectedAmount,
    },
    onHold,
  );
}

export async function checkout(request: Record<string, unknown>, onHold?: (until: string) => void) {
  const { default: Paystack } = await import("@paystack/inline-js");
  const { accessCode, reference, expiresAt } = await paymentRequest(request);
  if (expiresAt) onHold?.(expiresAt);
  await new Promise<void>((resolve, reject) =>
    new Paystack().resumeTransaction(accessCode, {
      onSuccess: () => resolve(),
      onCancel: () =>
        reject(
          new Error(
            request.serviceType === "lab"
              ? "Checkout closed. Resume your ten-minute hold in My appointments."
              : request.serviceType === "imaging"
                ? "Checkout closed. Resume your hold in My scans before it expires."
                : "Checkout closed. You can resume this slot during its 20-minute hold.",
          ),
        ),
      onError: () => reject(new Error("Payment could not be completed.")),
    }),
  );
  return verifyPayment(reference);
}

export async function verifyPayment(reference: string) {
  const receipt = await paymentRequest({ action: "verify", reference });
  if (receipt.state === "failed")
    throw new Error("Payment failed. Please choose an available time to try again.");
  if (receipt.state !== "completed")
    throw new Error(
      "Your payment is awaiting reconciliation. Keep reference " +
        reference +
        " and check your appointments before paying again.",
    );
  return receipt;
}
