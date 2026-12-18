import type { AppointmentStatus, OrderStatus } from "./types";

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

export function isPdfResult(file: Pick<File, "name" | "type">) {
  return (
    file.name.toLowerCase().endsWith(".pdf") &&
    (file.type === "application/pdf" || file.type === "")
  );
}

export function canPerformScan(status?: AppointmentStatus) {
  return status === "Checked in" || status === "Attended";
}
