import { allowed, sendSms } from "../_shared/delivery.ts";
Deno.serve(async (req) => {
  if (!allowed(req)) return new Response(null, { status: 403 });
  const b = await req.json();
  await sendSms(b.phone, b.message);
  return new Response(null, { status: 204 });
});
