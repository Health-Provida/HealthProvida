import { allowed, sendEmail } from "../_shared/delivery.ts";
import { sql } from "../_shared/imaging.ts";
import { env } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (!allowed(req)) return new Response(null, { status: 403 });

  const base = new URL(env("APP_URL")).origin;
  const jobs = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(6634130)`;
    await tx`select lab_private.tick()`;
    const configured = Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("RESEND_FROM"));
    return tx`update lab_private.jobs set lease_until=now()+interval '3 minutes',attempts=attempts+1 where key in (
   select key from lab_private.jobs where ${configured} and not cancelled and sent is null and due<=now() and attempts<6
    and (lease_until is null or lease_until<=now()) order by (kind='Booking confirmed') desc,due limit 50 for update skip locked
   ) returning *`;
  });
  await Promise.all(
    jobs.map(async (j) => {
      const route = j.route;
      const message =
        j.kind === "Result ready"
          ? "A private report is ready. Verify your email to open it."
          : j.kind === "Review your visit"
            ? "Please rate your recent visit."
            : j.kind === "Confirm availability"
              ? "Check this week’s opening hours."
              : j.kind === "Attendance overdue"
                ? "An appointment needs an attendance outcome."
                : "Sign in to see your update.";
      const action =
        j.kind === "Confirm availability"
          ? '<a href="' +
            base +
            route +
            '?confirm=1">No changes</a> · <a href="' +
            base +
            route +
            '">Edit</a>'
          : '<a href="' + base + route + '">Open Health Provida</a>';
      try {
        const [current] =
          await sql`select 1 from lab_private.jobs where key=${j.key} and not cancelled and sent is null`;
        if (!current) return;
        await sendEmail(
          j.recipient,
          "Health Provida · " + j.kind,
          "<p>" +
            message +
            "</p>" +
            (j.detail
              ? "<p>" +
                String(j.detail)
                  .replaceAll("&", "&amp;")
                  .replaceAll("<", "&lt;")
                  .replaceAll(">", "&gt;") +
                "</p>"
              : "") +
            action,
          "lab-" + j.key.replaceAll(" ", "-"),
        );
        await sql`update lab_private.jobs set sent=now(),lease_until=null where key=${j.key}`;
      } catch {
        await sql.begin(async (tx) => {
          await tx`update lab_private.jobs set failed_at=now(),lease_until=now()+make_interval(mins=>power(2,attempts)::int) where key=${j.key}`;
          if (j.attempts === 3)
            await tx`insert into public.contact_messages(sender_name,sender_email,sender_type,subject,message)
     values('Laboratory',${j.recipient},'provider','Service email delivery failed',${j.key})`;
        });
      }
    }),
  );
  return new Response(null, { status: 204 });
});
