import { supabase } from "./supabase";

export interface ScanService {
  booking_mode: "instant" | "request";
  reply_by?: string;
  service_id: string;
  clinic_id: number;
  paused: boolean;
  licence?: string;
  regulator?: string;
  verified_at?: string;
  hours?: Record<string, { open: string; close: string }>;
  plans?: string[];
  rating?: number;
  price_type?: string;
  updated_at?: string;
  synonyms?: string[];
  preparation?: string;
  accessibility?: string;
  next_available?: string;
  fee?: number;
  promotion?: { id: string; district: string; category: string; starts: string; ends: string };
  center_name: string;
  address: string;
  service: string;
  category: string;
  location: string;
  price: number;
  duration: number;
  turnaround: string;
}

export interface PatientScan extends Omit<ScanService, "category" | "duration"> {
  reference: string;
  state: "completed" | "pending" | "review";
  patient: string;
  starts_at: string;
  expires_at: string;
  code: string | null;
  booking_status: string | null;
  order_status: string | null;
  payment: string | null;
  report_id: string | null;
  appointment_id: string;
  intent: string;
  reviewed: boolean;
  policy?: { cutoff_hours?: number; refund_percent?: number };
}

const zone = { timeZone: "Africa/Lagos" };
export const today = () => new Date().toLocaleDateString("sv-SE", zone);
export const time = (value: string) =>
  new Date(value).toLocaleTimeString("en-GB", {
    ...zone,
    hour: "2-digit",
    minute: "2-digit",
  });
export const scanDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { ...zone, dateStyle: "medium" });
export const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
  }).format(amount);

export async function list<T>(name: string, args = {}): Promise<T[]> {
  if (!supabase) throw new Error("Imaging is unavailable.");
  const records: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.rpc(name, args).range(offset, offset + 499);
    if (error || !data) throw new Error("Could not load imaging information. Please try again.");
    records.push(...data);
    if (data.length < 500) return records;
  }
}

export const services = () => list<ScanService>("imaging_directory");
export const patientScans = () => list<PatientScan>("my_imaging_scans");
export const slots = (service: string, day: string) =>
  list<{ starts_at: string }>("imaging_slots", {
    service_key: service,
    scan_day: day,
  });

export async function imagingAction(fn: string, body: Record<string, unknown> | FormData) {
  if (!navigator.onLine) throw new Error("Reconnect and retry.");
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error || data?.error)
    throw new Error(
      (await error?.context?.json?.().catch(() => null))?.error || "Request failed. Please retry.",
    );
  return data;
}
export async function downloadReport(order: string, code: string, pin?: string, share?: string) {
  const data = await imagingAction("imaging-report", {
    action: "download",
    order,
    code: pin,
    share,
  });
  if (!(data instanceof Blob)) throw new Error("Report unavailable.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = "scan-" + code + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export function placements(rows: ScanService[], district: string) {
  const limit = Math.floor(rows.length / 5);
  const date = today();
  const sponsored = new Set<number>();
  const selected: ScanService[] = [];
  const organic: ScanService[] = [];
  for (const scan of rows) {
    const p = scan.promotion;
    if (
      p &&
      !scan.paused &&
      selected.length < limit &&
      !sponsored.has(scan.clinic_id) &&
      p.category === scan.category &&
      p.starts <= date &&
      date <= p.ends &&
      scan.address.toLowerCase().includes(p.district.toLowerCase()) &&
      (!district || p.district.toLowerCase() === district.trim().toLowerCase())
    ) {
      selected.push(scan);
      sponsored.add(scan.clinic_id);
    } else organic.push(scan);
  }
  let cursor = 0;
  return rows.map((_, i) => {
    const promoted = i % 5 === 0 && selected[i / 5];
    return promoted ? { ...promoted, sponsored: true } : { ...organic[cursor++], sponsored: false };
  });
}
