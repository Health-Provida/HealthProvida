import { env, settle } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const raw = await req.arrayBuffer(),
    signature = req.headers.get("x-paystack-signature") ?? "";
  if (!/^[0-9a-f]{128}$/i.test(signature))
    return new Response(null, { status: 401 });
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env("PAYSTACK_SECRET_KEY")),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["verify"],
  );
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(signature.match(/../g)!, (x) => parseInt(x, 16)),
      raw,
    ))
  )
    return new Response(null, { status: 401 });
  const { event, data } = JSON.parse(new TextDecoder().decode(raw));
  if (
    ["charge.success", "charge.failed"].includes(event) &&
    /^(?:IMG-)?[a-f0-9-]{36}$/i.test(data.reference)
  ) {
    await settle(
      data.reference,
      data.amount,
      data.currency,
      event === "charge.success",
    );
  }
  return new Response("OK");
});
