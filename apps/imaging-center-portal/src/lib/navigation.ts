export type Section =
  | "Overview"
  | "Appointments"
  | "Imaging Orders"
  | "Schedule & Availability"
  | "Services & Pricing"
  | "Payments & Payouts"
  | "Performance"
  | "Reviews"
  | "Centre Profile"
  | "Verification"
  | "Team & Staff"
  | "Settings"
  | "Help & Support";
export type DialogState = { kind: string; id?: string } | null;
import type { Role } from "./api";
export const paths: Record<Section, string> = {
  Overview: "/dashboard",
  Appointments: "/appointments",
  "Imaging Orders": "/orders",
  "Schedule & Availability": "/schedule",
  "Services & Pricing": "/services",
  "Payments & Payouts": "/payments",
  Performance: "/performance",
  Reviews: "/reviews",
  "Centre Profile": "/profile",
  Verification: "/verification",
  "Team & Staff": "/team",
  Settings: "/settings",
  "Help & Support": "/support",
};
export function allowed(role: Role, page: Section) {
  return (
    role === "Provider Owner" ||
    ["Overview", "Schedule & Availability", "Settings", "Help & Support"].includes(page) ||
    (role === "Front Desk" && page === "Appointments") ||
    (role === "Imaging Staff" && page === "Imaging Orders")
  );
}
