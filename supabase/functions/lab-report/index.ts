import {
  bind,
  challenge,
  Denied,
  failure,
  identity,
  sql,
  type Actor,
  type Tx,
} from "../_shared/imaging.ts";
import { bucket, digest, readPrivate, savePrivate, validatePdf } from "../imaging-report/files.ts";
import { cors, db, json } from "../_shared/services.ts";
const vault = "lab-private";
const response = (data: ArrayBuffer, mime = "application/pdf") =>
  new Response(data, {
    headers: {
      ...cors,
      "Cache-Control": "private, no-store",
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition":
        "attachment; filename=document." +
        (mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "pdf"),
    },
  });
async function report(tx: Tx, u: Actor, id: string) {
  await bind(tx, u, false);
  const [r] =
    await tx`select r.id,r.lab_id,r.order_id,r.patient_id,r.status,r.published_at>now()-interval '7 days' live,
 lab_private.member(o.lab_id,o.branch_id) and (o.branch_id is not null or lab_private.member(o.lab_id,null,true)) staff,
 public.can_publish_results(r.lab_id) publish,f.path,f.iv,f.digest,f.uploader,coalesce(lo.object_path,r.report_url) legacy,
 exists(select from lab_private.shares s join public.profiles p on p.id=s.provider where s.result=r.id and s.provider=${u.id} and
 s.revoked is null and s.expires>now() and p.status='active' and exists(select from public.appointments a join public.clinics c on a.clinic_id=c.id
 where a.patient_id=s.patient and c.owner_id=s.provider and a.status::text in ('confirmed','completed'))) shared
 from public.lab_results r join public.lab_orders o on o.id=r.order_id left join lab_private.reports f on f.result=r.id
 left join public.legacy_report_objects lo on lo.result_id=r.id where r.id=${id}`;
  if (!r) throw new Denied("Report unavailable.");
  return r;
}
async function referral(tx: Tx, u: Actor, id: string, upload = false) {
  await bind(tx, u, false);
  const [r] =
    await tx`select v.*,o.status,f.path file,f.iv,f.mime,lab_private.member(v.org,v.branch) staff
 from lab_private.visits v join public.lab_orders o on o.id=v.order_id left join lab_private.referrals f on f.visit=v.id
 where v.id=${id} for update of o`;
  if (!r || r.status !== "new" || (upload ? r.patient !== u.id || r.file : !r.staff || !r.file))
    throw new Denied("Request unavailable.");
  return r;
}
async function upload(u: Actor, form: FormData) {
  const action = String(form.get("action")),
    id = String(form.get("id")),
    file = form.get("file");
  if (
    !["report", "evidence", "refer"].includes(action) ||
    !(file instanceof File) ||
    !file.size ||
    file.size > 10485760
  )
    throw new Denied("Choose a file up to 10 MB.");
  const raw = new Uint8Array(await file.arrayBuffer());
  if (
    action === "report" &&
    (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf"))
  )
    throw new Denied("Choose a PDF.");

  if (file.type === "application/pdf") await validatePdf(raw);
  else if (
    !(
      file.type === "image/png" &&
      [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => v === raw[i]) &&
      [73, 69, 78, 68, 174, 66, 96, 130].every((v, i) => v === raw.at(i - 8))
    ) &&
    !(
      file.type === "image/jpeg" &&
      raw[0] === 255 &&
      raw[1] === 216 &&
      raw[2] === 255 &&
      raw.at(-2) === 255 &&
      raw.at(-1) === 217
    )
  )
    throw new Denied("Choose a readable PDF, JPEG or PNG.");
  const hash = await digest(raw);
  let prefix = u.id + "/" + action;
  if (action === "report") {
    const r = await sql.begin((tx) => report(tx, u, id));
    if (!r.staff || !r.publish)
      throw new Denied("Publication requires an authorised scientist or owner.");
    if (r.digest === hash && r.uploader === u.id) return json({ ok: true });
    if (r.path || r.status === "published")
      throw new Denied("This report has already been submitted.");
    prefix = r.lab_id + "/" + id;
  } else if (action === "refer") await sql.begin((tx) => referral(tx, u, id, true));
  else
    await sql.begin(async (tx) => {
      await bind(tx, u, false);
      const [ok] =
        await tx`select 1 from lab_private.config where lab_private.active() and ${id}=any(checklist)`;
      if (!ok || (id === "Laboratory photo" && file.type === "application/pdf"))
        throw new Denied("Check the document type and your session.");
    });
  const path = prefix + "/" + crypto.randomUUID() + ".bin";
  const iv = await savePrivate(path, raw, vault);
  try {
    const result = await sql.begin(async (tx) => {
      await bind(tx, u, false);
      if (action === "evidence") {
        const [doc] =
          await tx`insert into lab_private.documents(actor,label,path,mime,iv) select ${u.id},${id},${path},${file.type},${iv} where lab_private.active() returning id`;
        if (!doc) throw new Denied("Sign in again.");
        return doc;
      }
      if (action === "refer") {
        await referral(tx, u, id, true);
        await tx`insert into lab_private.referrals(visit,path,iv,mime) values(${id},${path},${iv},${file.type})`;
      } else {
        const draft = JSON.parse(String(form.get("draft")));
        await tx`select public.save_lab_report(${id},${draft.summary},${draft.comment},${JSON.stringify(draft.rows)}::jsonb,${path},${draft.updatedAt}::timestamptz)`;
        await tx`insert into lab_private.reports(result,path,iv,digest,uploader) values(${id},${path},${iv},${hash},${u.id})`;
      }
      return { ok: true };
    });
    return json(result);
  } catch (e) {
    const [linked] =
      await sql`select path from lab_private.reports where path=${path} union all select path from lab_private.documents where path=${path} union all select path from lab_private.referrals where path=${path}`;
    if (!linked) await bucket(vault).remove([path]);
    throw e;
  }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const u = await identity(req);
    if (req.headers.get("content-type")?.includes("multipart/form-data"))
      return await upload(u, await req.formData());
    const { action, id, code, provider, share, release } = await req.json();
    if (action === "evidence") {
      const d = await sql.begin(async (tx) => {
        await bind(tx, u, false);
        const [doc] =
          await tx`select * from lab_private.documents where id=${id} and ((actor=${u.id} and lab_private.active()) or lab_private.admin())`;
        if (!doc) throw new Denied("Document unavailable.");
        return doc;
      });
      return response(await readPrivate(d.path, d.iv, vault), d.mime);
    }
    if (action === "referral" || action === "confirm") {
      const f = await sql.begin(async (tx) => {
        const r = await referral(tx, u, id);
        if (action === "confirm")
          await tx`update lab_private.referrals set confirmed_by=${u.id} where visit=${id}`;
        return r;
      });
      if (action === "confirm") return json({ ok: true });
      return response(await readPrivate(f.file, f.iv, vault), f.mime);
    }
    const r = await sql.begin((tx) => report(tx, u, id));
    const patient = r.patient_id === u.id;
    if (!r.staff && (r.status !== "published" || (!patient && !r.shared)))
      throw new Denied("Report unavailable.");
    if (patient && release && (String(release) !== String(r.order_id) || !r.live))
      throw new Denied("This link expired. Open Results from your account.");
    if (patient && action === "revoke") {
      await sql`update lab_private.shares set revoked=now() where patient=${u.id} and id=${share} and result=${id}`;
      return json({ ok: true });
    }
    if (patient && action === "share" && r.status === "published") {
      const [row] =
        await sql`insert into lab_private.shares(result,patient,provider) select ${id},${u.id},p.id from public.profiles p
    where lower(p.email)=lower(${provider}) and p.status='active' and exists(select from public.appointments a join public.clinics c on a.clinic_id=c.id
    where a.patient_id=${u.id} and c.owner_id=p.id and a.status::text in ('confirmed','completed')) returning id`;
      if (!row) throw new Denied("Choose the email of a provider you have booked.");
      return json(row);
    }
    if (patient) {
      if (action === "send") {
        await challenge(u, "lab-result", String(id), undefined, true);
        return json({ sent: true });
      }
      if (!(await challenge(u, "lab-result", String(id), String(code ?? ""))))
        throw new Denied("Verify your email.");
    }
    if (!["open", "download"].includes(action)) throw new Denied("Invalid action.");
    let pdf: ArrayBuffer;
    if (r.path) pdf = await readPrivate(r.path, r.iv, vault);
    else {
      if (!r.legacy || r.legacy.includes("://") || r.status !== "published")
        throw new Denied("Private file unavailable.");
      const { data } = await db().storage.from("lab-results").download(r.legacy);
      if (!data) throw new Denied("Private file unavailable.");
      pdf = await data.arrayBuffer();
      await validatePdf(new Uint8Array(pdf));
    }
    await sql.begin(async (tx) => {
      const current = await report(tx, u, id);
      if (
        current.path !== r.path ||
        (!current.staff && (current.status !== "published" || (!patient && !current.shared)))
      )
        throw new Denied("Access expired or revoked.");
      await tx`select public.log_lab_activity(${r.lab_id},${action},'report',${id})`;
      if (patient)
        await tx`insert into lab_private.events(event,subject,org) select 'result_viewed',id,org from lab_private.visits where order_id=${r.order_id} on conflict do nothing`;
    });
    return response(pdf);
  } catch (e) {
    return failure(e);
  }
});
