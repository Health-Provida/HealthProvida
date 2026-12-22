import { supabase } from "./supabase";
export async function labRpc<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw Error("Laboratory services are unavailable.");
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw Error(error.message);
  return data as T;
}
export async function labFile(body: FormData | Record<string, unknown>) {
  if (!supabase) throw Error("Please sign in.");
  const { data, error } = await supabase.functions.invoke("lab-report", { body });
  if (error) {
    const response = await error.context?.json?.().catch(() => null);
    throw Error(response?.error || "Please try again later.");
  }
  return data;
}
export const naira = (n: number) => "₦" + n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
export const wat = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
export type Service = {
  org: number;
  lab: string;
  site: string;
  address: string;
  branch: number;
  method: string;
  mode: string;
  areas: string[];
  price_type: string;
  name: string;
  local_name: string;
  synonyms: string[];
  category: string;
  test: number;
  price: number;
  sample: string;
  preparation: string;
  turnaround: number;
  margin: number;
  total: number;
  fee: number;
  paused: boolean;
  promotion?: string;
};
export type Quote = {
  total: number;
  margin: number;
  fee: number;
  minutes: number;
  request: boolean;
  lines: { name: string; price: number; margin: number }[];
};
export const input = "block mt-1 w-full border rounded-xl p-3 bg-white";
export const button =
  "rounded-xl bg-[#006D3C] text-white font-semibold px-4 py-3 disabled:opacity-50";
export const panel = "space-y-4 min-w-0 rounded-2xl border border-[#D9E6D9] bg-white p-5 shadow-sm";
export const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to complete this action.";
