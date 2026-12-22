import { imagingKey, sql } from "./imaging.ts";
import { db } from "./services.ts";

// Run in the authenticated scheduled worker only. Original objects stay private,
// untouched and linked. Verification failures roll back the metadata change.
export async function preserveReports() {
 const batch=await sql`select order_id from imaging_private.reports where legacy and encrypted_path is null and revoked_at is null order by order_id limit 4`;
 if(!batch.length)return;
 const bucket=db().storage.from("imaging-results");
 const key=await crypto.subtle.importKey("raw",Uint8Array.from(atob(await imagingKey("report")),c=>c.charCodeAt(0)),"AES-GCM",false,["encrypt","decrypt"]);
 const hash=async(data:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",data))));
 for(const row of batch)await sql.begin(async tx=>{
   const [r]=await tx`select r.path,r.version,o.clinic_id from imaging_private.reports r join public.imaging_orders o on o.id=r.order_id
    where r.legacy and r.order_id=${row.order_id} and r.path=o.result_path and r.encrypted_path is null and r.revoked_at is null for update of r skip locked`;
   if(!r)return;
   const original=await bucket.download(r.path);
   if(original.error)throw new Error("Original unavailable");
   const raw=await original.data.arrayBuffer();
   const digest=await hash(raw);
   const path=[r.clinic_id,row.order_id,crypto.randomUUID()+".bin"].join("/");
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const params={name:"AES-GCM",iv,additionalData:new TextEncoder().encode(path)};
   const encrypted=await crypto.subtle.encrypt(params,key,raw);
   const saved=await bucket.upload(path,encrypted,{contentType:"application/octet-stream",cacheControl:"0",upsert:false});
   if(saved.error)throw new Error("Unable to store encrypted copy");
   const copy=await bucket.download(path);
   if(copy.error||await hash(await crypto.subtle.decrypt(params,key,await copy.data.arrayBuffer()))!==digest)throw new Error("Encrypted copy could not be verified");
   await tx`update imaging_private.reports set encrypted_path=${path},digest=${digest},iv=${btoa(String.fromCharCode(...iv))} where order_id=${row.order_id} and version=${r.version}`;
   await tx`insert into imaging_private.audit(clinic_id,action,entity) values(${r.clinic_id},'legacy_report_verified',${row.order_id})`;
 });
}
