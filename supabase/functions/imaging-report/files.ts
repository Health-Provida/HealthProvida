import { PDFDocument, PDFName, PDFDict } from "npm:pdf-lib@1.17.1";
import { Denied, imagingKey } from "../_shared/imaging.ts";
import { db } from "../_shared/services.ts";
const bytes = new TextEncoder();
const key = async () =>
  crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(await imagingKey("report")), (x) => x.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
export const bucket = (name = "imaging-results") => db().storage.from(name);

export async function validatePdf(raw: Uint8Array<ArrayBuffer>) {
  if (
    !new TextDecoder().decode(raw.slice(0, 8)).startsWith("%PDF-") ||
    !new TextDecoder().decode(raw.slice(-1024)).trimEnd().endsWith("%%EOF")
  )
    throw new Denied("Invalid PDF.");
  const pdf = await PDFDocument.load(raw, {
    throwOnInvalidObject: true,
    updateMetadata: false,
  }).catch(() => null);
  if (
    !pdf?.getPageCount() ||
    pdf.context
      .enumerateIndirectObjects()
      .some(
        ([, obj]) =>
          obj instanceof PDFDict &&
          [
            "JS",
            "JavaScript",
            "Launch",
            "OpenAction",
            "AA",
            "EmbeddedFiles",
            "RichMedia",
            "XFA",
          ].some((k) => obj.has(PDFName.of(k))),
      )
  )
    throw new Denied("Choose a readable PDF without scripts or attachments.");
}
export async function digest(raw: Uint8Array<ArrayBuffer>) {
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", raw))));
}
export async function savePrivate(
  path: string,
  raw: Uint8Array<ArrayBuffer>,
  name = "imaging-results",
) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const iv = btoa(String.fromCharCode(...nonce));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: bytes.encode(path) },
    await key(),
    raw,
  );
  const { error } = await bucket(name).upload(path, data, {
    contentType: "application/octet-stream",
    cacheControl: "0",
  });
  if (error) throw error;
  return iv;
}
export async function readPrivate(path: string, iv: string, name = "imaging-results") {
  const { data, error } = await bucket(name).download(path);
  if (error) throw error;
  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: Uint8Array.from(atob(iv), (x) => x.charCodeAt(0)),
      additionalData: bytes.encode(path),
    },
    await key(),
    await data.arrayBuffer(),
  );
}
