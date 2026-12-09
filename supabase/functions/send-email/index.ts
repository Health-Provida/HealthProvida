import { allowed, sendEmail } from "../_shared/delivery.ts";
Deno.serve(async (req) => {
  if (!allowed(req)) return new Response(null, { status: 403 });
  const b = await req.json();
  await sendEmail(b.to, b.subject, b.html);
  return new Response(null, { status: 204 });
});
