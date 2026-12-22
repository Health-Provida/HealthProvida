import { sql, bind, Denied, failure, identity, type Tx } from "../_shared/imaging.ts";
import { z } from "npm:zod@3.25.76";
import { cors, env, json, db } from "../_shared/services.ts";
import { applicationRows, validate, initial } from "./model.ts";

const text = z.string().trim().max(250);
const hours = z
  .array(
    z.object({
      day: text,
      isOpen: z.boolean(),
      openTime: text,
      closeTime: text,
    }),
  )
  .length(7);
const application = z.object({
  name: text,
  number: text,
  type: text,
  otherType: text,
  website: text,
  contact: text,
  role: text,
  email: text,
  phone: text,
  modalities: z.array(text).min(1).max(9),
  services: z
    .array(z.object({ category: text, name: text, price: text, duration: text }))
    .min(1)
    .max(150),
  scheduled: z.boolean(),
  walkIn: z.boolean(),
  turnaround: text,
  contrast: text,
  preparation: z.string().max(2000),
  identity: text,
  professional: text,
  photo: text,
  versions: z.object({ terms: text, fees: text, data: text }),
  authorized: z.literal(true),
  consent: z.literal(true),
  registration: text,
  branches: z
    .array(
      z.object({
        name: text,
        phone: text,
        email: text,
        street: text,
        city: text,
        state: text,
        lga: text,
        landmark: text,
        latitude: text,
        longitude: text,
        hours,
      }),
    )
    .min(1)
    .max(20),
});
const draft = application.extend({
  modalities: z.array(text).max(9),
  services: z.array(z.object({ category: text, name: text, price: text, duration: text })).max(150),
  authorized: z.boolean(),
  consent: z.boolean(),
});
const reason = z.string().trim().min(3).max(1000);
const id = z.string().uuid();
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("save"),
    id,
    step: z.number().int().min(0).max(3),
    application: draft,
  }),
  z.object({ action: z.literal("submit"), id, application }),
  z.object({ action: z.literal("field"), email: z.string().email(), name: text.min(1) }),
  z.object({ action: z.literal("queue") }),
  z.object({ action: z.literal("read-document"), id }),
  z.object({
    action: z.literal("licence"),
    center: z.number().int().positive(),
    licence: text.min(1),
    regulator: text.min(1),
    expiry: z.string().date(),
    reason,
  }),
  z.object({ action: z.literal("review-licence"), id, reason, accept: z.boolean() }),
  z.object({
    action: z.literal("catalog"),
    code: text.min(1),
    name: text.min(1),
    modality: text.min(1),
    synonyms: z.string().max(1000),
    preparation: z.string().trim().max(2000),
    approved: z.literal(true),
  }),
  z.object({
    action: z.literal("decide"),
    id,
    reason,
    status: z.enum([
      "More information needed",
      "Site visit scheduled",
      "Awaiting approval",
      "Verified",
      "Rejected",
      "Suspended",
      "Delisted",
    ]),
    flags: text.optional(),
    regulator: text.optional(),
    expiry: text.optional(),
  }),
  z.object({ action: z.literal("profile"), id, reason, accept: z.boolean() }),
  z.object({
    action: z.literal("promote"),
    center: z.number().int(),
    district: text.min(1),
    category: text.min(1),
    starts: z.string().date(),
    ends: z.string().date(),
  }),
  z.object({
    action: z.literal("document"),
    id,
    status: z.enum(["Verified", "More information needed", "Rejected"]),
    reason,
  }),
]);
async function notice(tx: Tx, email: string, key: string, kind: string, delay = 0) {
  await tx`insert into imaging_private.jobs(key,recipient,kind,due) values(${key},${email},${kind},now()+make_interval(days=>${delay})) on conflict do nothing`;
}
const transitions: Record<string, string[]> = {
  Submitted: ["More information needed", "Site visit scheduled", "Awaiting approval", "Rejected"],
  "Site visit scheduled": ["More information needed", "Awaiting approval", "Rejected"],
  "Awaiting approval": ["More information needed", "Verified", "Rejected"],
  Verified: ["Suspended", "Delisted"],
  Suspended: ["Awaiting approval", "Delisted"],
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const u = await identity(req);
    const parsed = request.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Check your application fields." }, 400);
    const b = parsed.data;
    const rules = z
      .object({
        required: z.array(z.enum(["registration", "identity", "professional", "photo"])),
        versions: z.object({ terms: text.min(1), fees: text.min(1), data: text.min(1) }),
      })
      .parse(JSON.parse(env("IMAGING_REGISTRATION_RULES")));
    return await sql.begin(async (tx) => {
      const member = b.action === "list" || b.action === "save" || b.action === "submit";
      await bind(tx, u, member);
      if (!member) {
        const [admin] = await tx`select public.has_admin_write() allowed`;
        if (!admin?.allowed) throw new Denied("Reviewer access required.");
      }
      if (b.action === "list") {
        await tx`update imaging_private.applications set actor=${u.id},claim_expires=null where actor is null and lower(email)=lower(${u.email}) and claim_expires>now() and status='Draft'`;
        const entries =
          await tx`select * from imaging_private.applications where actor=${u.id} order by updated_at desc`;
        return json({ entries, rules });
      }
      if (b.action === "queue")
        return json({
          centers:
            await tx`select i.clinic_id,c.practitioner_name name,i.lifecycle,i.expires_at,i.licence,i.regulator,
           r.id pending,r.licence proposed_licence,r.regulator proposed_regulator,r.expiry,r.reason,r.proposed_by=${u.id} as own
           from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
           left join imaging_private.licence_reviews r on r.clinic_id=i.clinic_id and r.reviewed_at is null
           where i.lifecycle='Verified' or (i.lifecycle='Awaiting approval' and exists(select from imaging_private.legacy_members m where m.clinic_id=i.clinic_id))
           order by c.practitioner_name`,
          entries:
            await tx`select id,clinic_id,email,status,reason,flags,reviewer,draft->>'name' as name from imaging_private.applications where status<>'Draft' order by updated_at desc`,
          documents:
            await tx`select id,clinic_id,label,status from public.imaging_documents where status='Submitted'`,
          edits: await tx`select * from imaging_private.edits where decision is null`,
        });
      if (b.action === "read-document") {
        const [doc] =
          await tx`select d.clinic_id,d.path from public.imaging_documents d join public.clinics c on c.id=d.clinic_id
          where d.id=${b.id} and c.owner_id<>${u.id} and d.status='Submitted'`;
        if (!doc || !doc.path.startsWith(doc.clinic_id + "/"))
          throw new Denied("Document unavailable.");
        const blob = await db().storage.from("imaging-verification").download(doc.path);
        if (blob.error) throw new Denied("Document unavailable.");
        await tx`insert into imaging_private.audit(clinic_id,actor,action,entity) values(${doc.clinic_id},${u.id},'document_downloaded',${b.id})`;
        return new Response(blob.data, {
          headers: {
            ...cors,
            "Content-Type": "application/octet-stream",
            "Cache-Control": "private, no-store",
            "Content-Disposition": "attachment; filename=verification.pdf",
          },
        });
      }
      if (b.action === "catalog") {
        const synonyms = [
          ...new Set(
            b.synonyms
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
          ),
        ];
        await tx`insert into public.imaging_catalog(code,name,modality,synonyms,preparation,approved_by)
          values(${b.code},${b.name},${b.modality},${synonyms},${b.preparation},${u.id})
          on conflict(code) do update set name=excluded.name, modality=excluded.modality, synonyms=excluded.synonyms,
          preparation=excluded.preparation,approved_by=excluded.approved_by`;
        await tx`insert into imaging_private.audit(actor,action,entity) values(${u.id},'catalog_approved',${b.code})`;
        return json({ ok: true });
      }
      if (b.action === "licence" || b.action === "review-licence") {
        const proposal =
          b.action === "review-licence"
            ? (
                await tx`select * from imaging_private.licence_reviews
          where id=${b.id} and reviewed_at is null and proposed_by<>${u.id} for update`
              )[0]
            : null;
        if (b.action === "review-licence" && !proposal)
          throw new Denied("A second officer must review a pending request.");
        const cid = b.action === "licence" ? b.center : proposal!.clinic_id;
        const [center] =
          await tx`select c.owner_id,p.email,i.lifecycle from public.imaging_centers i join public.clinics c on c.id=i.clinic_id
          join public.profiles p on p.id=c.owner_id where i.clinic_id=${cid} and c.owner_id<>${u.id} and
          (i.lifecycle='Verified' or (i.lifecycle='Awaiting approval' and exists(select from imaging_private.legacy_members m where m.clinic_id=i.clinic_id)))
          for update of i`;
        if (!center) throw new Denied("This center is not eligible for licence review.");
        if (b.action === "licence") {
          const [request] =
            await tx`insert into imaging_private.licence_reviews(clinic_id,licence,regulator,expiry,proposed_by,reason)
            select ${cid},${b.licence},${b.regulator},${b.expiry}::date,${u.id},${b.reason}
            where ${b.expiry}::date>(now() at time zone 'Africa/Lagos')::date on conflict do nothing returning id`;
          if (!request) throw new Denied("Check the expiry and any pending request.");
          await notice(tx, center.email, "licence/" + request.id, "Licence submitted");
        } else {
          if (b.accept) {
            const [approved] =
              await tx`update public.imaging_centers i set licence=r.licence,regulator=r.regulator,
              lifecycle='Verified',verified_at=now(),expires_at=r.expiry::timestamp at time zone 'Africa/Lagos'
              from imaging_private.licence_reviews r where r.id=${b.id} and i.clinic_id=r.clinic_id
              and r.expiry>(now() at time zone 'Africa/Lagos')::date returning i.clinic_id`;
            if (!approved) throw new Denied("The proposed licence has expired.");
            await tx`update public.clinics set is_active=true where id=${cid}`;
          }
          await tx`update imaging_private.licence_reviews set approved=${b.accept},reviewed_by=${u.id},reviewed_at=now(),decision_reason=${b.reason} where id=${b.id}`;
          await notice(
            tx,
            center.email,
            "licence-decision/" + b.id,
            b.accept ? "Licence verified" : "Licence rejected",
          );
        }
        return json({ ok: true });
      }
      if (b.action === "field") {
        const id = crypto.randomUUID(),
          a = { ...initial(b.email), name: b.name };
        await tx`insert into imaging_private.applications(id,email,draft,step,claim_expires) values(${id},${b.email},${tx.json(a)},0,now()+interval '7 days')`;
        await notice(tx, b.email, "claim/" + id, "Application draft");
        return json({ id });
      }
      if (b.action === "promote") {
        const [promotion] =
          await tx`insert into imaging_private.promotions(clinic_id,district,category,starts,ends)
         select i.clinic_id,${b.district},${b.category},${b.starts}::date,${b.ends}::date from public.imaging_centers i
         join public.clinics c on c.id=i.clinic_id where i.clinic_id=${b.center} and i.lifecycle='Verified' and c.is_active
          and i.expires_at>now() and position(lower(${b.district}) in lower(c.address))>0 and ${b.ends}::date>=${b.starts}::date
          and exists(select from public.imaging_services s where s.clinic_id=i.clinic_id and s.category=${b.category} and s.active and s.confirmed)
         returning id`;
        if (!promotion)
          throw new Denied("Check the verified center, district, published category and dates.");
        return json({ ok: true });
      }
      if (b.action === "profile") {
        const [edit] =
          await tx`update imaging_private.edits set decision=${b.accept ? "Approved" : "Rejected"},reason=${b.reason},reviewer=${u.id}
   where id=${b.id} and actor<>${u.id} and decision is null returning *`;
        if (!edit) throw new Denied("Edit unavailable.");
        if (b.accept)
          await tx`update public.clinics set ${tx(edit.changes, "practitioner_name", "address", "phone", "email", "description")} where id=${edit.clinic_id}`;
        await notice(tx, edit.changes.email, "profile/" + b.id, "Profile " + edit.decision);
        return json({ ok: true });
      }
      if (b.action === "document") {
        const [doc] =
          await tx`update public.imaging_documents d set status=${b.status} from public.clinics c join public.profiles p on c.owner_id=p.id
            where d.id=${b.id} and d.status='Submitted' and d.clinic_id=c.id and c.owner_id<>${u.id} returning d.clinic_id,p.email`;
        if (!doc) throw new Denied("Document unavailable.");
        await notice(tx, doc.email, "document/" + b.id, "Document " + b.status);
        await tx`insert into imaging_private.audit(clinic_id,actor,action,entity,reason) values(${doc.clinic_id},${u.id},${b.status},${b.id},${b.reason})`;
        return json({ ok: true });
      }
      const [row] =
        await tx`select * from imaging_private.applications where id=${b.id} for update`;
      if (b.action === "decide") {
        if (!row || row.actor === u.id || !transitions[row.status]?.includes(b.status))
          throw new Denied("Choose a valid next stage for another applicant.");
        let center = row.clinic_id;
        if (b.status === "Verified") {
          if (
            !row.reviewer ||
            row.reviewer === u.id ||
            !b.regulator ||
            !b.expiry ||
            !(Date.parse(b.expiry) > Date.now())
          )
            throw new Denied("A second officer, regulator and future expiry are required.");
          const a = application.parse(row.draft);
          if ([0, 1, 2, 3].some((i) => validate(a, i, rules)))
            throw new Denied("Request current agreements or missing evidence.");
          if (!center) {
            await tx`select set_config('imaging.reviewed',${b.id},true)`;
            const [approved] =
              await tx`select public.approve_provider_application(${b.id}::uuid) result`;
            center = approved.result.clinic_id;
            const branch = a.branches[0];
            const hours = Object.fromEntries(
              branch.hours.flatMap((h, i) =>
                h.isOpen ? [[i + 1, { open: h.openTime, close: h.closeTime }]] : [],
              ),
            );
            await tx`update public.clinics set city=${branch.city},state=${branch.state} where id=${center}`;
            await tx`insert into public.imaging_centers(clinic_id,hours,paused) values(${center},${tx.json(hours)},${!a.scheduled})`;
            const services = a.services.map((s) => ({
              ...s,
              clinic_id: center,
              price: +s.price,
              duration: +s.duration,
              location: branch.name,
              turnaround: a.turnaround,
              confirmed: false,
            }));
            await tx`insert into public.imaging_services ${tx(services)}`;
          }
          await tx`update public.imaging_centers set licence=${a.number},regulator=${b.regulator},verified_at=now(),expires_at=${b.expiry}::date at time zone 'Africa/Lagos' where clinic_id=${center}`;
        }
        if (center) {
          await tx`update public.imaging_centers set lifecycle=${b.status === "More information needed" ? "Suspended" : b.status} where clinic_id=${center}`;
          await tx`update public.clinics set is_active=${b.status === "Verified"} where id=${center}`;
        }
        if (b.status === "Rejected")
          await tx`update public.provider_applications set status='rejected',admin_notes=${b.reason} where id=${b.id}`;
        const flags = (b.flags || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (b.status === "More information needed" && !flags.length)
          throw new Denied("List the items to correct.");
        await tx`update imaging_private.applications set status=${b.status},reviewer=${u.id},reason=${b.reason},flags=${flags},clinic_id=${center},updated_at=now() where id=${b.id}`;
        await tx`insert into imaging_private.audit(clinic_id,actor,action,entity,reason) values(${center},${u.id},${b.status},${b.id},${b.reason})`;
        await notice(tx, row.email, crypto.randomUUID(), "Application " + b.status);
        if (flags.length)
          await notice(tx, row.email, "missing/" + b.id + "/" + Date.now(), "Missing items", 2);
        return json({ ok: true });
      }
      if (row && row.actor !== u.id) throw new Denied("Application unavailable.");
      const a = b.application;
      if (b.action === "save") {
        if (row && row.status !== "Draft") throw new Denied("Only drafts can be saved.");
        await tx`insert into imaging_private.applications(id,actor,email,step,draft) values(${b.id},${u.id},${a.email || u.email},${b.step},${tx.json(a)})
    on conflict(id) do update set draft=excluded.draft,email=excluded.email,step=excluded.step,updated_at=now() where imaging_private.applications.actor=${u.id} and imaging_private.applications.status='Draft'`;
        return json({ id: b.id });
      }
      if (row?.status === "Submitted") return json({ id: b.id });
      if (row && !["Draft", "More information needed"].includes(row.status))
        throw new Denied("Start a new application.");
      for (let i = 0; i < 4; i++) {
        const issue = validate(a, i, rules);
        if (issue) throw new Denied(issue);
      }
      if (a.photo && !/\.(png|jpg)$/.test(a.photo)) throw new Denied("Upload a PNG or JPEG photo.");
      for (const path of [a.identity, a.registration, a.professional, a.photo].filter(Boolean)) {
        const [file] =
          await tx`select 1 from storage.objects where bucket_id='registration-documents' and name=${path} and owner_id=${u.id}`;
        if (!path.startsWith(u.id + "/") || !file) throw new Denied("Upload your documents again.");
      }
      await tx`select id from public.profiles where id=${u.id} for update`;
      await tx`update imaging_private.jobs set cancelled=true where key like ${"missing/" + b.id + "/%"} and sent is null`;
      for (const [i, data] of applicationRows(a, u.id, b.id).entries()) {
        const id = i ? crypto.randomUUID() : b.id;
        const fields = {
          ...data,
          operating_hours: tx.json(JSON.parse(JSON.stringify(data.operating_hours))),
        };
        const branch = { ...a, branches: [a.branches[i]] };
        if (row?.status === "More information needed" && !i)
          await tx`update public.provider_applications set ${tx(fields)},requested_changes='{}'::jsonb where id=${id} and applicant_id=${u.id} and status='pending'`;
        else await tx`insert into public.provider_applications ${tx({ ...fields, id })}`;
        await tx`insert into imaging_private.applications(id,actor,email,draft,status,signed_at) values(${id},${u.id},${a.email},${tx.json(branch)},'Submitted',now())
   on conflict(id) do update set draft=excluded.draft,email=excluded.email,status='Submitted',signed_at=now(),updated_at=now(),reviewer=null,reason=null,flags=null`;
        await tx`insert into imaging_private.audit(actor,entity,action,reason) values(${u.id},${id},'Signed',${JSON.stringify(a.versions)})`;
        await notice(tx, a.email, crypto.randomUUID(), "Application submitted");
      }
      return json({ id: b.id });
    });
  } catch (e) {
    return failure(e);
  }
});
