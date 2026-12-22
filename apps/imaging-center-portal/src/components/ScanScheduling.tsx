import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { check, db, day, lagosTime } from "@/lib/api";
import { invoke } from "@/lib/access";
import type { Appointment } from "@/lib/types";
import type { Workspace } from "@/lib/workspace";

export function SlotChoices({
  appointment,
  serviceId,
}: {
  appointment?: Appointment;
  serviceId: string;
}) {
  const [date, setDate] = useState(appointment ? day(appointment.date) : day());
  const [time, select] = useState("");
  const slots = useQuery({
    queryKey: ["imaging-options", appointment?.id, appointment?.code, serviceId, date],
    enabled: !!date && !!(appointment || serviceId),
    retry: false,
    gcTime: 0,
    refetchInterval: 9000,
    queryFn: async () =>
      await check<{ starts_at: string }[] | null>(
        appointment
          ? db().rpc("imaging_change_slots", { booking_id: appointment.id, scan_day: date })
          : db().rpc("imaging_slots", { service_key: serviceId, scan_day: date }),
      ),
  });
  const options = slots.data ?? [];
  return (
    <>
      <div className="form-grid">
        <label className="form-field">
          Date
          <input
            type="date"
            name="date"
            min={day()}
            required
            className="field"
            value={date}
            onChange={(e) => {
              select("");
              setDate(e.target.value);
            }}
          />
        </label>
        <label className="form-field">
          Start time (WAT)
          <input
            className="field"
            type="time"
            name="time"
            required
            value={time}
            onChange={(e) => select(e.target.value)}
          />
        </label>
      </div>
      {!!date && !!(appointment || serviceId) && (
        <section className="slot-picker" aria-label="Available start times">
          <div className="flex items-center justify-between gap-3">
            <h3>Available times</h3>
            <button
              type="button"
              className="text-link"
              disabled={slots.isFetching}
              onClick={() => slots.refetch()}
            >
              Refresh
            </button>
          </div>
          {slots.isError ? (
            <p role="alert">Unable to load times. Reconnect and refresh.</p>
          ) : slots.isPending ? (
            <p role="status">Checking the schedule…</p>
          ) : options.length ? (
            <div className="slot-options">
              {options.map(({ starts_at }) => {
                const label = lagosTime(starts_at);
                return (
                  <button
                    type="button"
                    key={starts_at}
                    aria-pressed={label === time}
                    onClick={() => select(label)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : (
            <p>No published slots on this date. Try another day or check your operating hours.</p>
          )}
          <p>Availability is checked again when you save.</p>
        </section>
      )}
    </>
  );
}

export function ReferralReview({
  booking,
  run,
  busy,
  canConfirm,
}: {
  booking: string;
  run: Workspace["run"];
  busy: boolean;
  canConfirm: boolean;
}) {
  const [open, toggle] = useState(false);
  const request = <T,>(action: string) => invoke<T>("imaging-report", { booking, action });
  const file = useQuery({
    queryKey: ["imaging-referral", booking],
    queryFn: () =>
      request<{ uploaded: boolean; confirmed: boolean; type: string }>("referral-status"),
    enabled: open,
    retry: false,
    gcTime: 0,
  });
  return (
    <details className="slot-picker mt-4" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Private referral</summary>
      {open &&
        (file.isError ? (
          <button className="text-link" onClick={() => file.refetch()}>
            Unable to check. Retry
          </button>
        ) : !file.data ? (
          <p>Checking referral…</p>
        ) : !file.data.uploaded ? (
          <p>No referral attached.</p>
        ) : (
          <div className="flex flex-wrap gap-2 items-center">
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const blob = await request<Blob>("referral-file");
                  if (!(blob instanceof Blob)) throw new Error("Referral unavailable.");
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(blob);
                  link.download =
                    "referral." +
                    (file.data?.type === "image/png"
                      ? "png"
                      : file.data?.type === "image/jpeg"
                        ? "jpg"
                        : "pdf");
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
                })
              }
            >
              Download referral
            </button>
            {file.data.confirmed ? (
              <p>Requested scan confirmed</p>
            ) : (
              canConfirm && (
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => run(() => request("confirm-referral"), "Requested scan confirmed")}
                >
                  Confirm requested scan
                </button>
              )
            )}
          </div>
        ))}
    </details>
  );
}
