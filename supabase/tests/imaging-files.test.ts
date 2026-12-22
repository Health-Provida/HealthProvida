// Synthetic PDFs only. This test has no network or production database access.
import { PDFDocument, PDFName, PDFString } from "npm:pdf-lib@1.17.1";
Deno.env.set("SUPABASE_DB_URL", "postgres://fixture@127.0.0.1:1/fixture");
const { validatePdf } = await import("../functions/imaging-report/files.ts");
async function rejected(bytes: Uint8Array<ArrayBuffer>) {
  try {
    await validatePdf(bytes);
  } catch (error) {
    if (error instanceof Error && /Invalid PDF|readable PDF/.test(error.message)) return;
    throw error;
  }
  throw new Error("An invalid report was accepted");
}
Deno.test("valid report, corrupt file, empty document and active content", async () => {
  const pdf = await PDFDocument.create();
  await rejected(new TextEncoder().encode("This isn't a report"));
  const empty = await pdf.save({ addDefaultPage: false });
  await rejected(new Uint8Array(empty));
  pdf.addPage();
  const valid = new Uint8Array(await pdf.save());
  await validatePdf(valid);
  await rejected(valid.slice(0, valid.length - 12));
  pdf.catalog.set(PDFName.of("OpenAction"), PDFString.of("disallowed in reports"));
  await rejected(new Uint8Array(await pdf.save()));
});
