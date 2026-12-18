import { supabase } from "@healthprovida/supabase";
import type { Appointment, ImagingOrder, ImagingService, Notice } from "./types";
import { isPdfResult } from "./portal-rules";

export function db() {
  if (!supabase) throw new Error("Supabase is not configured. Check the workspace environment.");
  return supabase;
}
export async function check<T>(
  request: PromiseLike<{ data: T; error: { message: string } | null }>,
) {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return data;
}

export type Role = "Provider Owner" | "Front Desk" | "Imaging Staff";
export type Center = {
  clinic_id: number;
  paused: boolean;
  hours: Record<string, { open: string; close: string }>;
  confirmed_at: string | null;
  clinics: {
    practitioner_name: string;
    address: string;
    phone: string;
    email: string;
    description: string;
    verification: string;
    verification_note: string;
  };
};
export type Transaction = {
  id: string;
  appointment_id: string;
  amount: number;
  reference: string;
  status: string;
  created_at: string;
};
type Row = { id: string; created_at: string };
type Booking = Pick<
  Appointment,
  "id" | "patient" | "code" | "location" | "service" | "status" | "payment" | "hmo"
> & {
  starts_at: string;
  turnaround: string;
  imaging_orders?: Order | Order[] | null;
};
type Order = Row & {
  appointment_id: string;
  status: ImagingOrder["status"];
  result_path: string | null;
};

export async function centers() {
  return (await check(
    db()
      .from("imaging_centers")
      .select(
        "*,clinics(practitioner_name,address,phone,email,description,verification,verification_note)",
      )
      .order("clinic_id"),
  )) as Center[];
}

// PostgREST caps each response. Fetch in stable primary key order before computing totals.
async function rows<T>(table: string, center: number, sort = "id", columns = "*") {
  const records: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await check(
      db()
        .from(table)
        .select(columns)
        .eq("clinic_id", center)
        .order(sort)
        .range(offset, offset + 499),
    );
    if (!page) throw new Error("No response from the portal database.");
    records.push(...(page as unknown as T[]));
    if (page.length < 500) return records;
  }
}
// Read the booking and its single linked order in the same PostgREST snapshot.
// This avoids a second request racing a booking creation or cancellation.
export async function loadWorkflow(id: number, role: Role) {
  const fields = "id,patient,code,location,service,status,payment,hmo,starts_at,turnaround";
  const columns =
    role === "Front Desk"
      ? fields
      : fields + ",imaging_orders(id,appointment_id,created_at,status,result_path)";
  const bookings = await rows<Booking>("imaging_appointments", id, "id", columns);
  const scans = bookings.flatMap((b) => b.imaging_orders ?? []);
  const byBooking = new Map(scans.map((o) => [o.appointment_id, o]));
  const appointments: Appointment[] = bookings
    .map((b) => ({
      id: b.id,
      patient: b.patient,
      code: b.code,
      location: b.location,
      service: b.service,
      date: b.starts_at,
      time: lagosTime(b.starts_at),
      status: b.status,
      payment: b.payment,
      hmo: b.hmo,
      orderId: byBooking.get(b.id)?.id,
    }))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const details = new Map(bookings.map((b) => [b.id, b]));
  const orders: ImagingOrder[] = scans.sort(recent).map((o) => {
    const a = details.get(o.appointment_id);
    if (!a) throw new Error("The booking list changed. Refresh to reload.");
    return {
      id: o.id,
      appointmentId: a.id,
      patient: a.patient,
      service: a.service,
      location: a.location,
      scheduled: shortDate(a.starts_at) + " · " + lagosTime(a.starts_at),
      turnaround: a.turnaround,
      status: o.status,
      resultUploaded: !!o.result_path,
      resultPath: o.result_path,
    };
  });
  return { appointments, orders };
}
export async function loadPortal(id: number) {
  const role = (await check(db().rpc("imaging_role", { center_id: id }))) as Role | null;
  if (!role) throw new Error("You no longer have access to this centre.");
  const owner = role === "Provider Owner";
  const [services, notices, transactions, staff, reviews, replies, documents, tickets, blocks] =
    await Promise.all([
      rows<ImagingService>("imaging_services", id),
      rows<Notice & Row>("imaging_notices", id),
      owner ? rows<Transaction>("imaging_transactions", id) : [],
      owner
        ? rows<{ id: string; name: string; role: string; active: boolean }>("imaging_staff", id)
        : [],
      owner
        ? rows<{
            id: number;
            author_name: string;
            rating: number;
            review_text: string;
            status: string;
          }>("reviews", id, "id", "id,author_name,rating,review_text,status")
        : [],
      owner ? rows<{ review_id: number; reply: string }>("imaging_replies", id, "review_id") : [],
      owner
        ? rows<Row & { label: string; path: string; status: string }>("imaging_documents", id)
        : [],
      rows<Row & { category: string; subject: string; status: string }>("imaging_tickets", id),
      rows<{ id: string; day: string; reason: string }>("imaging_blockouts", id),
    ]);
  return {
    role,
    owner,
    services,
    transactions: transactions.sort(recent),
    staff,
    reviews,
    replies,
    documents: documents.sort(recent),
    tickets: tickets.sort(recent),
    blocks,
    notices: notices
      .sort(recent)
      .map((n) => ({ ...n, time: shortDate(n.created_at) + " · " + lagosTime(n.created_at) })),
  };
}
function recent(a: Row, b: Row) {
  return b.created_at.localeCompare(a.created_at);
}
export function lagosTime(value: string) {
  return new Date(value).toLocaleTimeString("en-GB", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function day(value: Date | string = new Date()) {
  return new Date(value).toLocaleDateString("sv-SE", { timeZone: "Africa/Lagos" });
}
export function shortDate(value: string) {
  return new Date(value).toLocaleDateString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
  });
}
export function save(table: string, key: string, id: string | number, values: object) {
  return check(db().from(table).update(values).eq(key, id).select(key).single());
}
export function insert(table: string, values: object) {
  return check(db().from(table).insert(values).select().single());
}
export async function upload(center: number, file: File, order?: string, label?: string) {
  if (!isPdfResult(file) || file.size > 10485760 || (await file.slice(0, 5).text()) !== "%PDF-")
    throw new Error("Choose a PDF up to 10 MB.");
  const bucket = order ? "imaging-results" : "imaging-verification";
  const path = [center, order, crypto.randomUUID() + ".pdf"].filter(Boolean).join("/");
  await check(db().storage.from(bucket).upload(path, file, { contentType: "application/pdf" }));
  if (order)
    await check(
      db().rpc("imaging_advance", { order_key: order, next_status: "Result ready", report: path }),
    );
  else await insert("imaging_documents", { clinic_id: center, label, path });
}
export async function download(path: string, verification = false) {
  const data = await check(
    db()
      .storage.from(verification ? "imaging-verification" : "imaging-results")
      .download(path),
  );
  if (!data) throw new Error("File unavailable");
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = verification ? "verification.pdf" : "result.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
