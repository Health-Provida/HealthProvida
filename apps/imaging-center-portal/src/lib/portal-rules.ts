import type { AppointmentStatus, OrderStatus } from "./types";

export type ScanRequest = {
  id: string;
  patient: string;
  service_id: string;
  service: string;
  location: string;
  duration: number;
  scan_day: string;
  preferred: string;
  alternative: string | null;
  reply_by: string;
  escalated_at: string | null;
  reason: string | null;
  starts_at: string | null;
  status: "Requested" | "Proposed" | "Accepted" | "Declined" | "Expired" | "Withdrawn";
};

export function matchesWindow(
  request: Pick<ScanRequest, "scan_day" | "preferred" | "alternative">,
  date: string,
  time: string,
) {
  const period = time < "12:00" ? "Morning" : time < "17:00" ? "Afternoon" : "Evening";
  return (
    !!time &&
    date === request.scan_day &&
    (request.preferred === period || request.alternative === period)
  );
}

export function canRecordAttendance(status: AppointmentStatus, appointmentStart: Date, now: Date) {
  if (["Attended", "No-show", "Cancelled"].includes(status)) return false;
  const elapsed = now.getTime() - appointmentStart.getTime();
  return elapsed >= 15 * 60 * 1000 && elapsed <= 48 * 60 * 60 * 1000;
}

export function nextOrderStatus(status: OrderStatus): OrderStatus | null {
  const transitions: Partial<Record<OrderStatus, OrderStatus>> = {
    New: "Accepted",
    Accepted: "Scan performed",
    "Scan performed": "Processing",
    Processing: "Result ready",
    "Result ready": "Completed",
  };
  return transitions[status] ?? null;
}

export function needsPriceCheck(
  service: { confirmed: boolean; price_checked_at?: string },
  now = Date.now(),
) {
  return (
    !service.confirmed ||
    (!!service.price_checked_at && now - Date.parse(service.price_checked_at) >= 90 * 86400000)
  );
}

export function isPdfResult(file: Pick<File, "name" | "type">) {
  return (
    file.name.toLowerCase().endsWith(".pdf") &&
    (file.type === "application/pdf" || file.type === "")
  );
}

export function canPerformScan(status?: AppointmentStatus) {
  return status === "Checked in" || status === "Attended";
}

// A plan on file does not imply the insurer has accepted this scan.
export function fundingLabel(booking?: { payment: string; eligibility?: string; hmo: string }) {
  if (!booking) return "Unlinked";
  const payment = booking.payment?.trim() || "Unconfirmed";
  const payer = /^company\b/i.test(payment) ? "Company" : /^hmo\b/i.test(payment) ? "HMO" : "";
  if (!payer) return payment === "Paid" ? "Direct payment" : payment;
  if (booking.eligibility?.trim().toLowerCase() !== "approved") return payer + " · Unconfirmed";
  return payer === "HMO" && booking.hmo && booking.hmo !== "—"
    ? "Approved HMO · " + booking.hmo
    : "Approved " + payer;
}
