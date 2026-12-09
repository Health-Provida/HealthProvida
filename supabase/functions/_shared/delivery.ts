import { env } from "./services.ts";
export const allowed = (r: Request) =>
  r.method === "POST" &&
  r.headers.get("authorization") === "Bearer " + env("DELIVERY_TOKEN");
export async function sendSms(phone: string, message: string) {
  const base = new URL(env("TERMII_BASE_URL"));
  if (base.protocol !== "https:") throw new Error("HTTPS required");
  const digits = phone.replace(/[^0-9]/g, "").replace(/^0/, "234");
  const res = await fetch(new URL("/api/sms/send", base), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: digits,
      from: env("TERMII_SENDER_ID"),
      sms: message,
      type: "plain",
      channel: "generic",
      api_key: env("TERMII_API_KEY"),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok || !(await res.json()).message_id)
    throw new Error("SMS delivery failed");
}
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  key?: string,
) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + env("RESEND_API_KEY"),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: JSON.stringify({
      from: env("RESEND_FROM"),
      to: [to],
      subject,
      html:
        "<header><strong>HealthProvida</strong></header><main>" +
        html +
        "</main>",
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error("Email delivery failed");
}
