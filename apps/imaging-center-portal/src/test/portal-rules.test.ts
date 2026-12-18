import { describe, expect, it } from "vitest";
import {
  canPerformScan,
  canRecordAttendance,
  isPdfResult,
  nextOrderStatus,
} from "@/lib/portal-rules";

describe("imaging portal operational rules", () => {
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
    expect(nextOrderStatus("Completed")).toBeNull();
    expect(nextOrderStatus("Cancelled")).toBeNull();
  });

  it("accepts PDF result files only", () => {
    expect(isPdfResult({ name: "scan-result.pdf", type: "application/pdf" })).toBe(true);
    expect(isPdfResult({ name: "scan-result.jpg", type: "image/jpeg" })).toBe(false);
    expect(isPdfResult({ name: "renamed.pdf", type: "image/jpeg" })).toBe(false);
  });
});
