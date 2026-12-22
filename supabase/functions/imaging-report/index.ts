import { bucket, digest, readPrivate, savePrivate, validatePdf } from "./files.ts";
import { referral } from "./referral.ts";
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
import { cors, json } from "../_shared/services.ts";
async function scope(tx: Tx, u: Actor, id: string) {
  await bind(tx, u, false);
  const [o] = await tx`select o.id,o.clinic_id,o.status,o.report_version,a.patient_id,a.id booking,
  public.imaging_role(o.clinic_id) in ('Provider Owner','Imaging Staff') and public.imaging_scope(o.clinic_id,a.location,a.id) staff,
  coalesce(r.encrypted_path,r.path) as path,r.legacy,r.encrypted_path,r.iv,r.digest,r.uploader,r.released_at,r.revoked_at
  from public.imaging_orders o join public.imaging_appointments a on a.id=o.appointment_id
  left join imaging_private.reports r on r.order_id=o.id and r.version=o.report_version where o.id=${id}`;
  if (!o) throw new Denied("Report unavailable.");
  return o;
}
async function upload(u: Actor, id: string, file: File) {
  if (
    !(file instanceof File) ||
    !file.name.toLowerCase().endsWith(".pdf") ||
    file.size > 10485760 ||
    file.type !== "application/pdf"
  )
    throw new Denied("Choose a PDF up to 10 MB.");
  const order = await sql.begin((tx) => scope(tx, u, id));
  if (!order.staff) throw new Denied("Assignment required.");
  const raw = new Uint8Array(await file.arrayBuffer());
  await validatePdf(raw);
  const hash = await digest(raw);
  if (order.digest === hash && !order.revoked_at && order.uploader === u.id)
    return json({ ok: true });
  if (order.status !== "Processing")
    throw new Denied("Start processing this order before uploading.");
  const path = [order.clinic_id, id, crypto.randomUUID() + ".bin"].join("/");
  const iv = await savePrivate(path, raw);
  try {
    await sql.begin(async (tx) => {
      await bind(tx, u);
      await tx`insert into imaging_private.reports(order_id,version,path,uploader,iv,digest)
    values(${id},${order.report_version + 1},${path},${u.id},${iv},${hash})`;
      await tx`select public.imaging_advance(${id},'Result ready',${path})`;
    });
  } catch (e) {
    // A disconnect can occur after commit. Never delete a linked object.
    const [linked] =
      await sql`select path from imaging_private.reports where order_id=${id} and digest=${hash} and uploader=${u.id}`;
    if (linked?.path !== path) await bucket().remove([path]);
    if (!linked || linked.path !== path) throw e;
  }
  return json({ ok: true });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const u = await identity(req);
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      const body = await req.formData();
      if (body.get("action") === "refer")
        return await referral(u, "refer", String(body.get("booking")), body.get("file") as File);
      return await upload(u, String(body.get("order")), body.get("file") as File);
    }
    const { order, action, code, provider, share, booking } = await req.json();
    if (["referral-status", "referral-file", "confirm-referral"].includes(action))
      return await referral(u, action, booking);
    const o = await sql.begin((tx) => scope(tx, u, order));
    const patient = o.patient_id === u.id;
    const uploader = o.staff && o.uploader === u.id;
    if (!o.path || o.revoked_at || (!uploader && (!o.released_at || o.status !== "Completed")))
      throw new Denied("Report unavailable.");
    if (uploader && action === "withdraw") {
      await sql.begin(async (tx) => {
        await bind(tx, u);
        const current = await scope(tx, u, order);
        if (!current.staff || current.uploader !== u.id || current.path !== o.path)
          throw new Denied("Access denied.");
        await tx`update imaging_private.reports set revoked_at=now() where order_id=${order} and version=${o.report_version} and revoked_at is null`;
        await tx`update imaging_private.shares set revoked_at=now() where order_id=${order} and revoked_at is null`;
        await tx`update public.imaging_orders set status='Processing',result_path=null where id=${order} and report_version=${o.report_version} and status in ('Result ready','Completed')`;
        await tx`insert into imaging_private.audit(clinic_id,actor,action,entity) values(${o.clinic_id},${u.id},'withdraw',${order + "/" + o.report_version})`;
      });
      return json({ ok: true });
    }
    if (patient && action === "shares")
      return json(
        await sql`select id,expires_at from imaging_private.shares where order_id=${order} and patient=${u.id} and revoked_at is null and expires_at>now()`,
      );
    if (patient && action === "revoke") {
      await sql`update imaging_private.shares set revoked_at=now() where patient=${u.id} and order_id=${order} and id=${share}`;
      return json({ ok: true });
    }
    if (patient && action === "share") {
      const [grant] =
        await sql`insert into imaging_private.shares(order_id,version,provider,patient)
     select ${order},${o.report_version},p.id,${u.id} from public.profiles p where p.status='active' and lower(p.email)=lower(${provider})
     and exists(select from public.imaging_appointments a join public.clinics c on c.id=a.clinic_id
     where a.patient_id=${u.id} and c.owner_id=p.id and a.status not in ('Cancelled','No-show')) returning id,expires_at`;
      if (!grant) throw new Denied("Choose a provider you have booked.");
      return json(grant);
    }
    if (patient) {
      if (action === "send") {
        await challenge(u, "result", order, undefined, true);
        return json({ sent: true });
      }
      if (!(await challenge(u, "result", order, String(code ?? ""))))
        throw new Denied("Enter your code.");
    } else if (!uploader && !share) throw new Denied("Access denied.");
    if (action !== "download") throw new Denied("Invalid action.");
    async function authorize(tx: Tx, record: boolean) {
      const current = await scope(tx, u, order);
      if (
        current.path !== o.path ||
        current.revoked_at ||
        (patient && current.patient_id !== u.id) ||
        (!uploader && (current.status !== "Completed" || !current.released_at)) ||
        (!patient && !uploader && !(await canShare(tx))) ||
        (uploader && !current.staff)
      )
        throw new Denied("Access expired or revoked.");
      if (record) {
        await tx`insert into imaging_private.audit(clinic_id,actor,action,entity) values(${o.clinic_id},${u.id},'download',${order + "/" + o.report_version})`;
        if (patient)
          await tx`insert into imaging_private.events(clinic_id,event,subject) values(${o.clinic_id},'result_viewed',${o.booking}) on conflict do nothing`;
      }
    }
    async function canShare(tx: Tx) {
      const [row] =
        await tx`select imaging_private.can_read_share(${share},${order},${u.id}) allowed`;
      return row.allowed === true;
    }
    await sql.begin((tx) => authorize(tx, false));
    if (o.legacy && !o.encrypted_path)
      throw new Denied("The private copy is being verified. Please retry shortly.");
    const pdf = await readPrivate(o.path, o.iv);
    await sql.begin((tx) => authorize(tx, true));
    return new Response(pdf, {
      headers: {
        ...cors,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename=report.pdf",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return failure(e);
  }
});
