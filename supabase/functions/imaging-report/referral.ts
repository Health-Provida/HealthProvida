import { bind, Denied, sql, type Actor, type Tx } from "../_shared/imaging.ts";
import { cors, json } from "../_shared/services.ts";
import { bucket, digest, readPrivate, savePrivate, validatePdf } from "./files.ts";

async function access(tx: Tx, u: Actor, id: string) {
  await bind(tx, u, false);
  const [visit] = await tx`select a.clinic_id,a.patient_id,a.status,o.status as stage,
  public.imaging_role(a.clinic_id) in ('Provider Owner','Imaging Staff') and public.imaging_scope(a.clinic_id,a.location,a.id) as staff,
  f.path,f.iv,f.digest,f.media_type,f.confirmed_at
  from public.imaging_appointments a join public.imaging_orders o on o.appointment_id=a.id
  left join imaging_private.referrals f on f.appointment_id=a.id
  where a.id=${id} for update of a,o`;
  if (
    !visit ||
    (!visit.staff && visit.patient_id !== u.id) ||
    ["Cancelled", "No-show"].includes(visit.status)
  )
    throw new Denied("Referral unavailable.");
  return visit;
}
const early = (stage: string) => ["New", "Accepted"].includes(stage);

export async function referral(u: Actor, action: string, id: string, file?: File) {
  const visit = await sql.begin((tx) => access(tx, u, id));
  if (action === "referral-status")
    return json({
      uploaded: !!visit.path,
      confirmed: !!visit.confirmed_at,
      type: visit.media_type,
    });
  if (action === "refer") {
    if (visit.patient_id !== u.id || !early(visit.stage))
      throw new Denied("Attach your referral before the scan.");
    if (!(file instanceof File) || !file.size || file.size > 10485760)
      throw new Denied("Choose a file up to 10 MB.");
    const raw = new Uint8Array(await file.arrayBuffer());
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
      throw new Denied("Choose a valid PDF, JPEG or PNG referral.");
    const hash = await digest(raw);
    if (visit.digest === hash) return json({ ok: true });
    if (visit.path)
      throw new Denied("A referral is already attached. Contact the center about corrections.");
    const path = [visit.clinic_id, id, "referral-" + crypto.randomUUID() + ".bin"].join("/");
    const iv = await savePrivate(path, raw);
    try {
      await sql.begin(async (tx) => {
        const current = await access(tx, u, id);
        if (current.patient_id !== u.id || !early(current.stage) || current.path)
          throw new Denied("Refresh your booking.");
        await tx`insert into imaging_private.referrals(appointment_id,patient,path,media_type,iv,digest)
     values(${id},${u.id},${path},${file.type},${iv},${hash})`;
        await tx`insert into imaging_private.audit(clinic_id,actor,action,entity) values(${visit.clinic_id},${u.id},'referral_uploaded',${id})`;
      });
    } catch (error) {
      const [linked] =
        await sql`select path,digest from imaging_private.referrals where appointment_id=${id}`;
      if (linked?.path !== path) await bucket().remove([path]);
      if (linked?.digest !== hash) throw error;
    }
    return json({ ok: true });
  }
  if (!visit.staff || !visit.path) throw new Denied("Assigned imaging staff only.");
  const data = action === "referral-file" ? await readPrivate(visit.path, visit.iv) : null;
  await sql.begin(async (tx) => {
    const current = await access(tx, u, id);
    if (!current.staff || current.path !== visit.path) throw new Denied("Assignment changed.");
    if (action === "confirm-referral") {
      if (current.confirmed_at) return;
      if (!early(current.stage))
        throw new Denied("Confirm the requested scan before recording it.");
      await tx`update imaging_private.referrals set confirmed_by=${u.id},confirmed_at=now() where appointment_id=${id}`;
    }
    await tx`insert into imaging_private.audit(clinic_id,actor,action,entity) values(${visit.clinic_id},${u.id},${data ? "referral_downloaded" : "referral_confirmed"},${id})`;
  });
  return data
    ? new Response(data, {
        headers: {
          ...cors,
          "Content-Type": "application/octet-stream",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": "attachment",
        },
      })
    : json({ ok: true });
}
