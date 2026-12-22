import { createClient } from "npm:@supabase/supabase-js@2.118.0";
export function env(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Missing configuration: " + name);
  return value;
}
export const db = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });
export class PaymentProviderError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super("Payment provider unavailable");
  }
}
export async function paystack(path: string, body?: unknown) {
  const response = await fetch("https://api.paystack.co" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + env("PAYSTACK_SECRET_KEY"),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.status)
    throw new PaymentProviderError(response.status, result?.code ?? "provider_error");
  return result.data;
}
export async function settle(
  reference: string,
  amount: number,
  currency: string,
  success: boolean,
) {
  const { data, error } = await db()
    .rpc(
      reference.startsWith("LAB-")
        ? "settle_lab_checkout"
        : reference.startsWith("IMG-")
          ? "settle_imaging_checkout"
          : "settle_booking_checkout",
      {
        ref: reference,
        paid_amount: amount,
        paid_currency: currency,
        succeeded: success,
      },
    )
    .single<{
      state: string;
      appointment_id: string | null;
      amount_kobo: number;
    }>();
  if (error) throw error;
  return {
    reference,
    state: data.state,
    appointmentId: data.appointment_id,
    amount: data.amount_kobo / 100,
  };
}
