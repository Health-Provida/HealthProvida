import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/utils/supabase";
import { imagingAction, scanDate, time, today, type PatientScan } from "@/utils/imaging";

type Props = { scan: PatientScan; run: (action: () => Promise<unknown>) => Promise<void> };
const field =
  "block w-full rounded-lg border border-emerald-100 bg-white p-2 text-base text-gray-900";
const action = "rounded-lg bg-[#064E3B] px-4 py-2 text-white disabled:opacity-50";
export function BookingChanges({ scan, run }: Props) {
  const [mode, change] = useState<"cancel" | "reschedule" | null>(null);
  const [day, setDay] = useState(() =>
    new Date(scan.starts_at).toLocaleDateString("sv-SE", { timeZone: "Africa/Lagos" }),
  );
  const [slot, choose] = useState("");
  const cutoff = new Date(Date.parse(scan.starts_at) - (scan.policy?.cutoff_hours ?? 0) * 3600000);
  const times = useQuery({
    queryKey: ["scan-change-slots", scan.appointment_id, scan.code, day],
    enabled: mode === "reschedule" && !!day,
    gcTime: 0,
    refetchInterval: 9000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("imaging_change_slots", {
        booking_id: scan.appointment_id,
        scan_day: day,
      });
      if (error) throw error;
      return data as { starts_at: string }[];
    },
  });
  if (cutoff.getTime() <= Date.now())
    return <span className="text-sm">Booking changes closed</span>;
  return (
    <details
      className="w-full"
      onToggle={(e) => {
        if (!e.currentTarget.open) change(null);
      }}
    >
      <summary className="cursor-pointer font-semibold">Change appointment</summary>
      <div className="mt-3 space-y-3 rounded-xl border border-[#DCE5DF] bg-[#F0F7F3] p-4">
        <p>
          Changes close {scanDate(cutoff.toISOString())} at {time(cutoff.toISOString())} WAT. The
          cancellation refund is {scan.policy?.refund_percent ?? 100}% of the amount paid.
        </p>
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            aria-pressed={mode === "reschedule"}
            className="aria-pressed:underline"
            onClick={() => change("reschedule")}
          >
            Reschedule
          </button>
          <button
            type="button"
            aria-pressed={mode === "cancel"}
            className="text-red-800 aria-pressed:underline"
            onClick={() => change("cancel")}
          >
            Cancel appointment
          </button>
        </div>
        {mode && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
              void run(async () => {
                if (!navigator.onLine)
                  throw new Error("Reconnect before changing this appointment.");
                if (!reason) throw new Error("Enter a reason for the change.");
                const { error } = await supabase.rpc("change_my_imaging_scan", {
                  booking_id: scan.appointment_id,
                  current_code: scan.code,
                  decision: mode,
                  new_slot: mode === "cancel" ? null : slot,
                  reason,
                });
                if (error) {
                  if (mode === "reschedule") void times.refetch();
                  throw new Error(error.message || "Check My scans before retrying.");
                }
                change(null);
              });
            }}
          >
            {mode === "reschedule" && (
              <>
                <label>
                  New date
                  <input
                    className={field}
                    required
                    type="date"
                    min={today()}
                    value={day}
                    onChange={(e) => {
                      setDay(e.target.value);
                      choose("");
                    }}
                  />
                </label>
                {times.isError ? (
                  <button type="button" onClick={() => times.refetch()}>
                    Could not load times. Retry
                  </button>
                ) : times.isLoading ? (
                  <p role="status">Checking availability…</p>
                ) : times.data?.length ? (
                  <label>
                    New time (WAT)
                    <select
                      className={field}
                      value={slot}
                      required
                      onChange={(e) => choose(e.target.value)}
                    >
                      <option value="">Choose an available time</option>
                      {times.data.map((t) => (
                        <option key={t.starts_at} value={t.starts_at}>
                          {time(t.starts_at)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p role="status">No other slots on this date. Choose a different day.</p>
                )}
                <p>Save a new pass after rescheduling. The current code will expire.</p>
              </>
            )}
            <label>
              Reason for change
              <textarea className={field} required maxLength={500} name="reason" />
            </label>
            <button
              className={action}
              disabled={
                mode === "reschedule" &&
                (!times.isSuccess || !times.data.some((t) => t.starts_at === slot))
              }
            >
              {mode === "cancel" ? "Confirm cancellation" : "Confirm new time"}
            </button>
          </form>
        )}
      </div>
    </details>
  );
}

export function ReferralUpload({ scan, run }: Props) {
  const [open, toggle] = useState(false);
  const current = useQuery({
    queryKey: ["private-referral", scan.appointment_id],
    enabled: open,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      imagingAction("imaging-report", { action: "referral-status", booking: scan.appointment_id }),
  });
  return (
    <details className="w-full" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold">Private referral</summary>
      {open &&
        (current.isError ? (
          <button type="button" onClick={() => current.refetch()}>
            Could not load referral. Retry
          </button>
        ) : current.isPending ? (
          <p>Checking referral…</p>
        ) : current.data.uploaded ? (
          <p role="status">
            {current.data.confirmed
              ? "Requested scan confirmed by the imaging center."
              : "Referral received. Awaiting confirmation."}
          </p>
        ) : (
          <form
            className="mt-3 grid gap-3 rounded-xl border border-[#DCE5DF] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              const body = new FormData(e.currentTarget);
              body.set("action", "refer");
              body.set("booking", scan.appointment_id);
              void run(async () => {
                await imagingAction("imaging-report", body);
                await current.refetch();
              });
            }}
          >
            <label>
              Referral from your provider
              <input
                className={field}
                name="file"
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                required
              />
            </label>
            <p>
              Attach one PDF, JPEG or PNG up to 10 MB. Only authorized imaging staff can open it.
            </p>
            <button className={action}>Attach referral</button>
          </form>
        ))}
    </details>
  );
}
