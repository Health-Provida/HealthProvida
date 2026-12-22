import { db } from "./api";
export async function invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  if (!navigator.onLine) throw new Error("You’re offline. Reconnect and retry.");
  const { data, error } = await db().functions.invoke(fn, { body });
  if (error || data?.error) {
    const message = await error?.context?.json?.().catch(() => null);
    throw new Error(
      message?.error || data?.error || "Unable to confirm this request. Please retry.",
    );
  }
  return data as T;
}
export const access = (action: string, values: Record<string, unknown> = {}) =>
  invoke<{ ok: boolean; needsPassword?: boolean }>("imaging-access", { action, ...values });
