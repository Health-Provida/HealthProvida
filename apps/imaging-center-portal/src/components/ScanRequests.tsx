import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, ArrowRight } from "lucide-react";
import { check, db, day, lagosTime, shortDate } from "@/lib/api";
import { usePortal } from "@/lib/workspace";
import { type ScanRequest, matchesWindow } from "@/lib/portal-rules";

function Reply({ item }: { item: ScanRequest }) {
  const { busy, run } = usePortal();
  const [date, setDate] = useState(item.scan_day);
  const [time, setTime] = useState("");
  const [decline, setDecline] = useState(false);
  const matches = matchesWindow(item, date, time);

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const reason = new FormData(event.currentTarget).get("reason");
        void run(
          () =>
            check(
              db().rpc("respond_imaging_request", {
                request_key: item.id,
                decision: decline ? "Declined" : matches ? "Accepted" : "Proposed",
                proposed_start: decline ? null : date + "T" + time + ":00+01:00",
                decline_reason: decline ? reason : null,
              }),
            ),
          decline
            ? "Request declined"
            : matches
              ? "Time accepted. Awaiting checkout."
              : "New time sent to patient",
        );
      }}
    >
      {decline ? (
        <label className="form-field">
          Reason visible to patient
          <input
            className="field"
            name="reason"
            required
            maxLength={300}
            placeholder="Give a brief reason without medical details"
          />
        </label>
      ) : (
        <>
          <div className="form-grid">
            <label className="form-field">
              Scan date
              <input
                className="field"
                type="date"
                required
                min={day()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="form-field">
              Start time (WAT)
              <input
                className="field"
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
          </div>
          <p className="text-muted-foreground">
            {time && !matches
              ? "Outside the requested windows. The patient must agree to this time."
              : "Check equipment and staff availability before replying. Capacity is checked again at checkout."}
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className={decline ? "btn btn-danger" : "btn btn-primary"}
        >
          {decline ? "Confirm decline" : time && !matches ? "Propose new time" : "Accept request"}
        </button>
        <button
          className="btn btn-secondary"
          disabled={busy}
          type="button"
          onClick={() => setDecline(!decline)}
        >
          {decline ? "Back" : "Decline"}
        </button>
      </div>
    </form>
  );
}

export function ScanRequests({ summary = false }: { summary?: boolean }) {
  const { center, role, location, search, navigate } = usePortal();
  const [history, setHistory] = useState(false);
  const queue = useQuery({
    queryKey: ["imaging-requests", center.clinic_id, role],
    queryFn: async () => {
      const requests: ScanRequest[] = [];
      for (let from = 0; ; from += 500) {
        const page =
          (await check<ScanRequest[] | null>(
            db()
              .rpc("imaging_requests", { center_id: center.clinic_id })
              .range(from, from + 499),
          )) ?? [];
        requests.push(...page);
        if (page.length < 500) return requests;
      }
    },
    enabled: role !== "Imaging Staff",
    refetchInterval: 5000,
    gcTime: 0,
  });
  if (role === "Imaging Staff") return null;
  if (queue.isError)
    return (
      <button type="button" className="btn btn-secondary" onClick={() => queue.refetch()}>
        Could not load requests. Retry
      </button>
    );
  const records = queue.data ?? [];
  const waiting = records.filter((item) => item.status === "Requested");
  if (summary)
    return waiting.length ? (
      <button className="btn btn-soft mb-4" onClick={() => navigate("Appointments")}>
        <Clock size={16} /> Scan requests awaiting reply · {waiting.length} <ArrowRight size={16} />
      </button>
    ) : null;
  const visible = records.filter(
    (item) =>
      (history || item.status === "Requested") &&
      (location === "All locations" || item.location === location) &&
      [item.patient, item.service, item.id].join(" ").toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section aria-label="Scan requests" className="card card-pad mb-4 space-y-3 text-sm">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-base font-semibold">Scan requests · {waiting.length} awaiting reply</h2>
        <button className="text-link" aria-pressed={history} onClick={() => setHistory(!history)}>
          {history ? "Awaiting reply only" : "All requests"}
        </button>
      </div>
      {queue.isPending ? (
        <p role="status">Checking requests…</p>
      ) : (
        !visible.length && (
          <p className="text-muted-foreground">
            No matching requests. The reply deadline counts only opening hours.
          </p>
        )
      )}
      {visible.map((item) => (
        <details key={item.id} className="slot-picker">
          <summary>
            <span className="font-semibold">
              {item.patient} · {item.service}
            </span>
            <span className="block text-sm font-normal">
              {item.location} · {item.duration} min · {shortDate(item.scan_day)} · {item.preferred}
              {item.alternative && " or " + item.alternative}
            </span>
            <span className="block text-sm font-semibold">
              {item.status === "Requested"
                ? (item.escalated_at ? "Escalated to support · " : "") +
                  "Reply by " +
                  shortDate(item.reply_by) +
                  " at " +
                  lagosTime(item.reply_by) +
                  " WAT"
                : item.status === "Proposed"
                  ? "Awaiting patient decision"
                  : item.status === "Accepted"
                    ? "Awaiting payment"
                    : item.status}
            </span>
          </summary>
          <p>
            Request {item.id.slice(0, 8)} ·{" "}
            {item.reason ||
              (item.starts_at
                ? shortDate(item.starts_at) + " at " + lagosTime(item.starts_at) + " WAT"
                : "No payment taken")}
          </p>
          {item.status === "Requested" && <Reply item={item} />}
        </details>
      ))}
    </section>
  );
}
