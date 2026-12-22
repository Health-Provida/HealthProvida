import { supabase } from "./supabase";
export const labTimeZone = "Africa/Lagos";
export const localDay = (date = new Date()) =>
  date.toLocaleDateString("sv-SE", { timeZone: labTimeZone });
export const wat = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    timeZone: labTimeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Unable to complete this action. Please try again.";
export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw Error("The service is unavailable.");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw Error(error.message);
  return data as T;
}
export async function edge<T>(name: string, body: FormData | Record<string, unknown>): Promise<T> {
  if (!supabase) throw Error("The service is unavailable.");
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const detail = await error.context?.json?.().catch(() => null);
    throw Error(detail?.error || "Unable to confirm this action. Please retry.");
  }
  return data as T;
}
export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export type Hours = Record<string, { open: string; close: string }>;
export type Branch = { id: number; name: string; address: string; hours: Hours };
export type Team = { id: string; name: string; role: string; branch: number | null; email: string };
export type Visit = {
  id: string;
  site: string;
  path: string;
  method: string;
  branch: number;
  payment: string;
  cover: string;
  state: string;
  starts: string;
  ends: string;
  alternative?: string;
  deadline: string;
  escalated: boolean;
  address: string;
  area: string;
  collector?: string;
  checked_in?: string;
  quote: {
    fee: number;
    total: number;
    margin: number;
    lines: { id: number; type: string; name: string; preparation: string; price: number }[];
  };
};
