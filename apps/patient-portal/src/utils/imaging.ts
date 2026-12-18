import { supabase } from "./supabase";

export interface ScanService {
  service_id: string;
  center_name: string;
  address: string;
  service: string;
  category: string;
  location: string;
  price: number;
  duration: number;
  turnaround: string;
}

export interface PatientScan extends Omit<
  ScanService,
  "category" | "duration"
> {
  reference: string;
  state: "completed" | "pending" | "review";
  patient: string;
  starts_at: string;
  expires_at: string;
  code: string | null;
  booking_status: string | null;
  order_status: string | null;
  payment: string | null;
  result_path: string | null;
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

async function list<T>(name: string, args = {}): Promise<T[]> {
  if (!supabase) throw new Error("Imaging is unavailable.");
  const records: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .rpc(name, args)
      .range(offset, offset + 499);
    if (error || !data)
      throw new Error("Could not load imaging information. Please try again.");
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

export async function downloadReport(path: string, code: string) {
  const { data, error } = await supabase.storage
    .from("imaging-results")
    .download(path);
  if (error || !data)
    throw new Error("Could not download your report. Please try again.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = "scan-" + code + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
