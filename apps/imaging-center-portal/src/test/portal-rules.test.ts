import { describe, expect, it } from "vitest";
import {
  canPerformScan,
  fundingLabel,
  canRecordAttendance,
  isPdfResult,
  nextOrderStatus,
  needsPriceCheck,
  matchesWindow,
} from "@/lib/portal-rules";

describe("imaging portal operational rules", () => {
  it("requires a counter-offer outside the patient's date and WAT windows", () => {
    const request = { scan_day: "2027-01-02", preferred: "Morning", alternative: "Evening" };
    expect(matchesWindow(request, request.scan_day, "11:59")).toBe(true);
    expect(matchesWindow(request, request.scan_day, "12:00")).toBe(false);
    expect(matchesWindow(request, request.scan_day, "16:59")).toBe(false);
    expect(matchesWindow(request, request.scan_day, "17:00")).toBe(true);
    expect(matchesWindow(request, "2027-01-03", "09:00")).toBe(false);
  });
  it("allows attendance to be recorded from 15 minutes after the scan slot", () => {
    const start = new Date("2026-12-17T09:00:00");
    expect(canRecordAttendance("Confirmed", start, new Date("2026-12-17T09:14:59"))).toBe(false);
    expect(canRecordAttendance("Confirmed", start, new Date("2026-12-17T09:15:00"))).toBe(true);
  });

  it("stops attendance updates after 48 hours and for terminal appointment states", () => {
    const start = new Date("2026-12-17T09:00:00");
    expect(canRecordAttendance("Checked in", start, new Date("2026-12-19T09:00:00"))).toBe(true);
    expect(canRecordAttendance("Checked in", start, new Date("2026-12-19T09:00:01"))).toBe(false);
    expect(canRecordAttendance("Cancelled", start, new Date("2026-12-17T10:00:00"))).toBe(false);
  });

  it("requires check-in or recorded attendance before performing a scan", () => {
    expect(canPerformScan("Checked in")).toBe(true);
    expect(canPerformScan("Attended")).toBe(true);
    for (const status of ["Confirmed", "Rescheduled", "Cancelled", "No-show", undefined] as const)
      expect(canPerformScan(status)).toBe(false);
  });
  it("only advances imaging orders through the supported lifecycle", () => {
    expect(nextOrderStatus("New")).toBe("Accepted");
    expect(nextOrderStatus("Accepted")).toBe("Scan performed");
    expect(nextOrderStatus("Scan performed")).toBe("Processing");
    expect(nextOrderStatus("Processing")).toBe("Result ready");
    expect(nextOrderStatus("Result ready")).toBe("Completed");
    expect(nextOrderStatus("Cancelled")).toBeNull();
    expect(nextOrderStatus("Completed")).toBeNull();
    expect(nextOrderStatus("Cancelled")).toBeNull();
  });

  it("flags confirmed prices at the 90-day boundary", () => {
    const service = { confirmed: true, price_checked_at: "2026-01-01T00:00:00Z" };
    const check = Date.parse(service.price_checked_at) + 90 * 86400000;
    expect(needsPriceCheck(service, check - 1)).toBe(false);
    expect(needsPriceCheck(service, check)).toBe(true);
    expect(needsPriceCheck({ confirmed: false })).toBe(true);
  });
  it("keeps insurer and employer payments separate until eligibility is approved", () => {
    const scan = { payment: "HMO", hmo: "Plan A", eligibility: "Unconfirmed" };
    expect(fundingLabel(scan)).toBe("HMO · Unconfirmed");
    expect(fundingLabel({ ...scan, payment: "Paid" })).toBe("Direct payment");
    expect(fundingLabel({ ...scan, eligibility: "Approved" })).toBe("Approved HMO · Plan A");
    expect(fundingLabel({ ...scan, payment: "Company", eligibility: "Approved" })).toBe(
      "Approved Company",
    );
  });

  it("accepts PDF result files only", () => {
    expect(isPdfResult({ name: "scan-result.pdf", type: "application/pdf" })).toBe(true);
    expect(isPdfResult({ name: "scan-result.jpg", type: "image/jpeg" })).toBe(false);
    expect(isPdfResult({ name: "renamed.pdf", type: "image/jpeg" })).toBe(false);
  });
});
