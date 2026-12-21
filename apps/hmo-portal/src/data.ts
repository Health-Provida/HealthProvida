import { useOutletContext } from "react-router-dom";
import { supabase } from "@healthprovida/supabase";

export const client = supabase!;
export async function rpc(name: string, args: Record<string, unknown> = {}) {
  if (import.meta.env.DEV && import.meta.env.VITE_HMO_DEMO_ID) {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (session && session.user.id === import.meta.env.VITE_HMO_DEMO_ID) {
      const res = await fetch("/hmo/__demo", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, args }),
      });
      return res.json();
    }
  }
  return client.rpc(name, args);
}
export type Account = {
  name: string;
  title: string;
  email: string;
  organisation: string;
  orgId: number;
};
export type Provider = {
  id: number;
  name: string;
  kind: string;
  location: string;
  address: string;
  phone: string;
  services: string[];
  plans: string[];
};
export type Plan = { code: string; name: string; summary: string | null };
export type Booking = {
  id: string;
  member: string;
  provider: number;
  plan: string;
  day: string;
  time: string;
  status: "pending" | "confirmed" | "attended" | "cancelled" | "no_show";
  outcome: "pending" | "verified" | "not_verified";
  created_at: string;
  updated_at: string;
  requested_at: string;
  verified_at: string | null;
  checked_in_at: string | null;
  wait_minutes: number | null;
};
type Rating = { provider: number; stars: number; count: number };
export type Workspace = {
  account: Account;
  providers: Provider[];
  plans: Plan[];
  bookings: Booking[];
  ratings: Rating[];
  weeks: string[];
};
export type Period = { start: string; end: string };
export async function workspace(
  { start, end }: Period,
  reference?: string,
): Promise<Workspace> {
  const { data, error } = await rpc("hmo_workspace", {
    p_start: start,
    p_end: end,
    p_reference: reference ?? null,
  });
  if (error) throw error;
  return data;
}

export function today(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Lagos" }).format(
    date,
  );
}
export function shift(day: string, days: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function formatDate(day: string, withTime = false) {
  return (
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      day: "2-digit",
      month: "short",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    }).format(new Date(day)) + (withTime ? " WAT" : "")
  );
}
export const week = (start: string) => ({ start, end: shift(start, 6) });
export const range = ({ start, end }: Period) =>
  formatDate(start) + " – " + formatDate(end);
export const reference = (id: string) =>
  "HPV-BK-" + id.slice(0, 8).toUpperCase();
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
export const labels = {
  attended: "Attended",
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  no_show: "No-show",
  verified: "Verified",
  not_verified: "Not verified",
};
export function stats(bookings: Booking[], ratings: Rating[]) {
  const attended = bookings.filter((b) => b.status === "attended");
  const waits = attended.flatMap((b) =>
    b.wait_minutes === null ? [] : [b.wait_minutes],
  );
  const responses = ratings.reduce((sum, r) => sum + r.count, 0);
  const rating = responses
    ? ratings.reduce((sum, r) => sum + r.stars * r.count, 0) / responses
    : null;
  const wait = waits.length
    ? Math.round(waits.reduce((sum, n) => sum + n, 0) / waits.length)
    : null;
  const percent = bookings.length
    ? (100 * attended.length) / bookings.length
    : null;
  return {
    total: bookings.length,
    attended: attended.length,
    cancelled: bookings.filter((b) => b.status === "cancelled").length,
    no_show: bookings.filter((b) => b.status === "no_show").length,
    verified: bookings.filter((b) => b.outcome === "verified").length,
    pending: bookings.filter((b) => b.outcome === "pending").length,
    not_verified: bookings.filter((b) => b.outcome === "not_verified").length,
    samples: waits.length,
    responses,
    wait,
    percent,
    average: wait === null ? "—" : wait + " min",
    score: rating === null ? "—" : rating.toFixed(1) + " / 5",
    rate: percent === null ? "—" : percent.toFixed(1) + "%",
  };
}
export function performance(data: Workspace) {
  return data.providers
    .map((provider) => ({
      ...provider,
      ...stats(
        data.bookings.filter((b) => b.provider === provider.id),
        data.ratings.filter((r) => r.provider === provider.id),
      ),
    }))
    .sort((a, b) => b.attended - a.attended || b.total - a.total);
}
export function reportRows(data: Workspace, period: Period) {
  const summary = stats(data.bookings, data.ratings);
  return [
    ["Weekly healthcare utilisation report", data.account.organisation],
    ["Period (WAT)", range(period)],
    [
      "Bookings",
      "Attended",
      "Attendance",
      "Cancelled",
      "No-show",
      "Verified",
      "Pending verification",
      "Not verified",
      "Average wait",
      "Average rating",
    ],
    [
      summary.total,
      summary.attended,
      summary.rate,
      summary.cancelled,
      summary.no_show,
      summary.verified,
      summary.pending,
      summary.not_verified,
      summary.average,
      summary.score,
    ],
    [],
    [
      "Provider",
      "Location",
      "Bookings",
      "Attended",
      "Attendance",
      "Average wait",
      "Wait samples",
      "Average rating",
      "Responses",
    ],
    ...performance(data)
      .filter((p) => p.total)
      .map((p) => [
        p.name,
        p.location,
        p.total,
        p.attended,
        p.rate,
        p.average,
        p.samples,
        p.score,
        p.responses,
      ]),
  ];
}
export function csv(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const s = String(value);
          const safe = /^\s*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s;
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
export function download(filename: string, rows: (string | number)[][]) {
  const href = URL.createObjectURL(
    new Blob(["\uFEFF", csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = href;
  link.download = filename + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function useWorkspace() {
  return useOutletContext<{ data: Workspace; period: Period }>();
}
