import { allowed, sendEmail, sendSms } from "../_shared/delivery.ts";
import { db } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (!allowed(req)) return new Response(null, { status: 403 });
  const client = db();
  const { data, error } = await client.rpc("claim_notices");
  if (error) throw error;
  await Promise.all(
    data.map(
      async (n: {
        id: number;
        channel: string;
        recipient: string;
        subject: string;
        message: string;
        lease: string;
        attempts: number;
      }) => {
        let patch;
        try {
          if (n.channel === "sms") await sendSms(n.recipient, n.message);
          else
            await sendEmail(
              n.recipient,
              n.subject,
              "<p>" +
                n.message
                  .replaceAll("&", "&amp;")
                  .replaceAll("<", "&lt;")
                  .replaceAll(">", "&gt;") +
                "</p>",
              "hp-notice-" + n.id,
            );
          patch = { sent_at: new Date().toISOString(), lease: null };
        } catch {
          patch = {
            available_at: new Date(
              Date.now() + Math.min(3600, 60 * 2 ** n.attempts) * 1000,
            ).toISOString(),
            lease: null,
          };
        }
        const { error } = await client
          .from("notification_outbox")
          .update(patch)
          .eq("id", n.id)
          .eq("lease", n.lease);
        if (error) throw error;
      },
    ),
  );
  return new Response(null, { status: 204 });
});
