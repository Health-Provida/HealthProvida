import { allowed, sendEmail } from "../_shared/delivery.ts";
import { preserveReports } from "../_shared/preserve-reports.ts";
import { sql } from "../_shared/imaging.ts";
import { env } from "../_shared/services.ts";
Deno.serve(async (req) => {
  if (!allowed(req)) return new Response(null, { status: 403 });
  await preserveReports();
  const base = new URL(env("APP_URL")).origin;
  const jobs = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(6634129)`;
    await tx`select imaging_private.plan_notices()`;
    const configured = Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("RESEND_FROM"));
    return tx`update imaging_private.jobs set lease_until=now()+interval '3 minutes',attempts=attempts+1 where key in (
   select key from imaging_private.jobs where ${configured} and not cancelled and sent is null and due<=now() and attempts<6
    and (lease_until is null or lease_until<=now()) order by (kind='Confirmed') desc,due limit 50 for update skip locked
   ) returning *`;
  });
  await Promise.all(
    jobs.map(async (j) => {
      const schedule = [
        "Confirm availability",
        "Daily schedule",
        "Appointment alert",
        "Attendance overdue",
      ].includes(j.kind);
      const registration = /^Application |Missing items/.test(j.kind);
      const route = /^(New booking request|Booking request)/.test(j.kind)
        ? "/imaging-center/appointments"
        : registration
          ? "/imaging-center/register"
          : schedule
            ? "/imaging-center/schedule"
            : j.kind === "Confirm prices"
              ? "/imaging-center/services"
              : j.kind === "Annual renewal" || /^(Profile |Licence |Document )/.test(j.kind)
                ? "/imaging-center/verification"
                : j.kind === "Result ready"
                  ? "/results"
                  : "/appointments";
      const message =
        j.kind === "Result ready"
          ? "A private report is ready. Verify your email to open it."
          : j.kind === "Review"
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
          await sql`select 1 from imaging_private.jobs where key=${j.key} and not cancelled and sent is null`;
        if (!current) return;
        await sendEmail(
          j.recipient,
          "Health Provida · " + j.kind,
          "<p>" + message + "</p>" + action,
          "imaging-" + j.key.replaceAll(" ", "-"),
        );
        await sql`update imaging_private.jobs set sent=now(),lease_until=null where key=${j.key}`;
      } catch {
        await sql.begin(async (tx) => {
          await tx`update imaging_private.jobs set failed_at=now(),lease_until=now()+make_interval(mins=>power(2,attempts)::int) where key=${j.key}`;
          if (j.attempts === 3)
            await tx`insert into public.contact_messages(sender_name,sender_email,sender_type,subject,message)
     values('Imaging',${j.recipient},'provider','Service email delivery failed',${j.key})`;
        });
      }
    }),
  );
  return new Response(null, { status: 204 });
});
