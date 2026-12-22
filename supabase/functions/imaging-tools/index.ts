import { z } from "npm:zod@3.25.76";
import { bind, challenge, Denied, failure, identity, password, sql } from "../_shared/imaging.ts";
import { cors, json, paystack } from "../_shared/services.ts";
const text = z.string().trim().min(1).max(1000);
const booking = z.string().uuid();
const center = z.number().int().positive();
const rating = z.number().int().min(1).max(5);
const bank = { center, number: z.string().regex(/^\d{10}$/), bank: z.string().regex(/^\d{3,6}$/) };
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("intent"), booking }),
  z.object({
    action: z.literal("review"),
    booking,
    ratings: z.object({
      Overall: rating,
      "Staff friendliness": rating,
      "Quality of care": rating,
      "Wait time": rating,
      Communication: rating,
      Cleanliness: rating,
      "Price accuracy": rating,
    }),
    review: z.string().max(1000),
  }),
  z.object({ action: z.literal("reply"), center, booking, message: text }),
  z.object({ action: z.literal("report"), center, booking, message: text }),
  z.object({
    action: z.literal("profile"),
    center,
    changes: z.object({
      practitioner_name: text,
      phone: text,
      address: text,
      email: z.string().email(),
      description: z.string().max(2000),
    }),
  }),
  z.object({
    action: z.literal("letter"),
    center,
    plan: z.enum(["Pro", "Facility"]),
    price: z.number().nonnegative(),
  }),
  z.object({ action: z.literal("bank"), ...bank, password: text }),
  z.object({ action: z.literal("confirm"), ...bank, code: text }),
  z.object({ action: z.literal("summary"), center, days: z.union([z.literal(7), z.literal(30)]) }),
]);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const u = await identity(req);
    const body = input.safeParse(await req.json());
    if (!body.success) return json({ error: "Check the required fields." }, 400);
    const b = body.data;
    if (b.action === "review" || b.action === "intent") {
      return await sql.begin(async (tx) => {
        await bind(tx, u, false);
        const [a] =
          await tx`select a.*,o.status as stage from public.imaging_appointments a join public.imaging_orders o on o.appointment_id=a.id
     where a.id=${b.booking} and a.patient_id=${u.id} for update`;
        if (!a) throw new Denied("Appointment unavailable.");
        if (b.action === "review") {
          if (a.status !== "Attended" && a.stage !== "Completed")
            throw new Denied("A verified visit is required.");
          await tx`insert into imaging_private.feedback(appointment_id,clinic_id,ratings,review) values(${a.id},${a.clinic_id},${tx.json(b.ratings)},${b.review}) on conflict do nothing`;
          await tx`insert into imaging_private.events(clinic_id,event,subject) values(${a.clinic_id},'review',${a.id}) on conflict do nothing`;
        } else {
          if (!["Confirmed", "Rescheduled"].includes(a.status))
            throw new Denied("Appointment closed.");
          await tx`update public.imaging_appointments set intent='Coming' where id=${b.booking}`;
        }
        return json({ ok: true });
      });
    }
    const cid = b.center;
    if (b.action === "bank") await password(u, b.password);
    return await sql.begin(async (tx) => {
      await bind(tx, u);
      const [owner] =
        await tx`select offers from public.imaging_centers where clinic_id=${cid} and public.imaging_role(${cid})='Provider Owner' for share`;
      if (!owner) throw new Denied("Owner access required.");
      switch (b.action) {
        case "profile":
          await tx`insert into imaging_private.edits(clinic_id,actor,changes) values(${cid},${u.id},${tx.json(b.changes)})`;
          break;
        case "letter":
          if (owner.offers[b.plan] !== b.price) throw new Denied("Refresh the offer.");
          await tx`insert into imaging_private.letters(clinic_id,plan,price,signer) values(${cid},${b.plan},${b.price},${u.id}) on conflict do nothing`;
          break;
        case "summary":
          return json({
            promotions:
              await tx`select p.*,count(h.reference)::int as holds,count(h.appointment_id)::int as bookings
              from imaging_private.promotions p left join public.imaging_checkouts h on h.promotion_id=p.id
              where p.clinic_id=${cid} group by p.id order by p.starts desc`,
            outcomes: await tx`select count(*)::int as bookings,
                 count(*) filter(where a.status='Attended')::int as attended,
                 count(*) filter(where a.status in ('Attended','No-show'))::int as recorded,
                 count(*) filter(where o.status='Completed')::int as completed,
                 round(avg((r.ratings->>'Overall')::numeric),1) as rating,
                 count(r.appointment_id)::int as reviews
                 from public.imaging_appointments a join public.imaging_orders o on o.appointment_id=a.id
                 left join imaging_private.feedback r on r.appointment_id=a.id
                 where a.clinic_id=${cid} and a.starts_at between now()-make_interval(days=>${b.days}) and now()`,
            funnel:
              await tx`select event,coalesce(source,'') source,count(distinct subject)::int total from imaging_private.events
       where clinic_id=${cid} and recorded_at>=now()-make_interval(days=>${b.days}) group by event,source order by event`,
            finance:
              await tx`select coalesce(sum(amount-fees),0) net from public.imaging_transactions where clinic_id=${cid} and status in ('Paid','Settled') and created_at>=now()-make_interval(days=>${b.days})`,
            feedback:
              await tx`select * from imaging_private.feedback where clinic_id=${cid} order by created_at desc`,
            margins:
              await tx`select m.*,s.name from imaging_private.margins m join public.imaging_services s on s.id=m.service_id where s.clinic_id=${cid}`,
            bank: await tx`select verified_name,available_at from imaging_private.bank_changes where clinic_id=${cid}`,
            letters:
              await tx`select plan,price,signed_at from imaging_private.letters where clinic_id=${cid}`,
          });
        case "reply": {
          const [done] =
            await tx`update imaging_private.feedback set reply=${b.message} where appointment_id=${b.booking} and clinic_id=${cid} and reply is null returning appointment_id`;
          if (!done) throw new Denied("Only one reply is allowed.");
          break;
        }
        case "report": {
          const [done] =
            await tx`update imaging_private.feedback set reported=${b.message} where appointment_id=${b.booking} and clinic_id=${cid} and reported is null returning appointment_id`;
          if (!done) throw new Denied("Report unavailable.");
          await tx`insert into public.imaging_tickets(clinic_id,user_id,category,subject,description) values(${cid},${u.id},'Moderation',${"Review " + b.booking},${b.message})`;
          break;
        }
        case "bank":
        case "confirm": {
          const scope = [cid, b.bank, b.number].join("/");
          if (b.action === "bank") {
            const result = await paystack(
              "/bank/resolve?account_number=" + b.number + "&bank_code=" + b.bank,
            );
            if (result.account_number !== b.number || !result.account_name)
              throw new Denied("Verify the account details.");
            await challenge(u, "bank", scope, undefined, true);
            return json({ name: result.account_name });
          }
          if (!(await challenge(u, "bank", scope, b.code))) throw new Denied("Verify your code.");
          const result = await paystack("/transferrecipient", {
            type: "nuban",
            name: "Health Provida payout",
            account_number: b.number,
            bank_code: b.bank,
            currency: "NGN",
          });
          if (!result.recipient_code || !result.details?.account_name)
            throw new Denied("Gateway did not verify this account.");
          await tx`insert into imaging_private.bank_changes(clinic_id,actor,recipient,verified_name)
      values(${cid},${u.id},${result.recipient_code},${result.details.account_name})
      on conflict(clinic_id) do update set actor=excluded.actor,recipient=excluded.recipient,verified_name=excluded.verified_name,requested_at=now(),available_at=now()+interval '24 hours'`;
          break;
        }
      }
      return json({ ok: true });
    });
  } catch (e) {
    return failure(e);
  }
});
