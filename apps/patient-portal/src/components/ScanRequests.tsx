import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/utils/supabase";
import { list, money, scanDate, time, today, type ScanService } from "@/utils/imaging";
import { payForImaging } from "@/utils/paystack";

const primary =
  "rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50";
const field =
  "mt-1 block w-full rounded-xl border border-gray-300 bg-white p-3 text-base font-normal text-gray-900";
const windows = ["Morning", "Afternoon", "Evening"];
const when = (date: string) => scanDate(date) + " at " + time(date) + " WAT";

type ScanRequest = {
  price: number;
  fee: number;
  center_name: string;
  held: boolean;
  alternatives: Pick<ScanService, "service_id" | "center_name" | "location">[] | null;
  id: string;
  patient: string;
  service_id: string;
  service: string;
  location: string;
  duration: number;
  scan_day: string;
  preferred: string;
  alternative: string | null;
  reply_by: string;
  escalated_at: string | null;
  reason: string | null;
  starts_at: string | null;
  status: "Requested" | "Proposed" | "Accepted" | "Declined" | "Expired" | "Withdrawn";
};

async function submit(fn: string, body: Record<string, unknown>) {
  if (!supabase || !navigator.onLine) throw new Error("Reconnect and try again.");
  const { error } = await supabase.rpc(fn, body);
  if (error)
    throw new Error(
      error.code === "P0001"
        ? error.message
        : "Could not save your request. Check My scans before retrying.",
    );
}

function Quote({ price, fee = 0 }: { price: number; fee?: number }) {
  return (
    <>
      <p>
        Scan {money(price)} · Convenience fee {fee ? money(fee) : "waived"} · Total{" "}
        {money(price + fee)}
      </p>
      <p>
        On your first visit the imaging center may charge a separate card opening fee. It is
        excluded from this total.
      </p>
    </>
  );
}

export function RequestForm({ scan, source }: { scan: ScanService; source: string }) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [preferred, setPreferred] = useState(windows[0]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!scan.reply_by)
    return (
      <p className="mt-4">
        This center needs to publish its opening hours before it can take requests.
      </p>
    );
  return (
    <form
      className="mt-5 space-y-4 border-t pt-5 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !user) return;
        const form = new FormData(e.currentTarget);
        const name = String(form.get("patient")).trim();
        if (!name) return setError("Enter your full name.");
        setBusy(true);
        setError("");
        try {
          await submit("request_imaging_scan", {
            service_key: scan.service_id,
            patient_name: name,
            requested_day: form.get("date"),
            preferred_window: preferred,
            alternative_window: form.get("alternative") || null,
            expected_kobo: Math.round(scan.price * 100) + Math.round((scan.fee ?? 0) * 100),
            attribution: source,
          });
          navigate("/appointments");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Please retry.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="rounded-xl bg-emerald-50 p-4 text-emerald-950">
        <h3 className="font-semibold">Request to Book · 2-hour response promise</h3>
        <p>
          Expect a reply by {when(scan.reply_by)} if you send now. The clock pauses while the center
          is closed.
        </p>
        <p className="mt-1">
          No payment now. Your appointment is confirmed after you agree on a time and complete
          checkout.
        </p>
      </div>
      {user ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="font-semibold">
              Your full name
              <input
                name="patient"
                className={field}
                required
                maxLength={150}
                defaultValue={profile?.full_name ?? ""}
              />
            </label>
            <label className="font-semibold">
              Preferred scan date
              <input name="date" className={field} required type="date" min={today()} />
            </label>
            <label className="font-semibold">
              Preferred window
              <select
                className={field}
                value={preferred}
                onChange={(e) => setPreferred(e.target.value)}
              >
                {windows.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </label>
            <label className="font-semibold">
              Alternative window (optional)
              <select key={preferred} className={field} name="alternative">
                <option value="">No alternative</option>
                {windows
                  .filter((w) => w !== preferred)
                  .map((w) => (
                    <option key={w}>{w}</option>
                  ))}
              </select>
            </label>
          </div>
          <p>Morning starts before noon, afternoon from noon and evening from 5 pm WAT.</p>
          <Quote price={scan.price} fee={scan.fee} />
          <button className={primary} disabled={busy}>
            {busy ? "Sending…" : "Send request"}
          </button>
        </>
      ) : (
        <Link
          className="inline-block font-semibold text-emerald-700"
          to="/login"
          state={{
            from: { pathname: "/imaging", search: window.location.search },
          }}
        >
          Sign in to request this scan
        </Link>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}{" "}
          <Link to="/appointments" className="underline">
            My scans
          </Link>
        </p>
      )}
    </form>
  );
}

const labels: Record<ScanRequest["status"], string> = {
  Requested: "Awaiting center response",
  Proposed: "New time proposed",
  Accepted: "Time agreed · Payment required",
  Declined: "Request declined",
  Expired: "Request expired",
  Withdrawn: "Request withdrawn",
};

export function MyScanRequests() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["my-scan-requests", user?.id],
    queryFn: () => list<ScanRequest>("imaging_requests", { center_id: null }),
    enabled: !!user,
    gcTime: 0,
    refetchInterval: 9000,
  });
  async function act(task: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      await Promise.all(
        ["my-scan-requests", "patient-scans", "scan-times", "scan-services"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setBusy(false);
    }
  }
  if (query.isError)
    return (
      <button onClick={() => query.refetch()} className="text-sm underline">
        Could not load scan requests. Retry
      </button>
    );
  return (
    <>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {query.data
        ?.filter((r) => !r.held)
        .map((r) => {
          const active = ["Requested", "Accepted", "Proposed"].includes(r.status);
          const respond = (accept: boolean) =>
            act(() =>
              submit("decide_imaging_request", {
                request_key: r.id,
                accept_time: accept,
              }),
            );
          return (
            <article
              key={r.id}
              className="mt-4 space-y-2 rounded-xl border border-teal-100 bg-teal-50/50 p-4 text-sm text-gray-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-gray-900">
                  {r.service} · {r.center_name}
                </h3>
                <span className="rounded-lg bg-white px-3 py-1 font-semibold text-teal-900">
                  {labels[r.status]}
                </span>
              </div>
              <p>
                {r.location} · Requested {scanDate(r.scan_day)} · {r.preferred}
                {r.alternative && " or " + r.alternative}
              </p>
              {r.status === "Requested" && (
                <p>
                  Reply due by {when(r.reply_by)}. {r.escalated_at && "Support has been alerted. "}
                  No payment taken.
                </p>
              )}
              {active && r.starts_at && (
                <p className="font-semibold">Scan time · {when(r.starts_at)}</p>
              )}
              {r.reason && <p>Reason from center · {r.reason}</p>}
              {r.status === "Accepted" && <Quote price={r.price} fee={r.fee} />}
              <div className="flex flex-wrap items-center gap-4">
                {r.status === "Proposed" && (
                  <button className={primary} disabled={busy} onClick={() => respond(true)}>
                    Accept new time
                  </button>
                )}
                {r.status === "Accepted" && r.starts_at && (
                  <button
                    disabled={busy}
                    className={primary}
                    onClick={() =>
                      act(() =>
                        payForImaging(
                          r.service_id,
                          r.starts_at!,
                          r.patient,
                          r.price + r.fee,
                          "directory",
                          undefined,
                          r.id,
                        ),
                      )
                    }
                  >
                    Pay {money(r.price + r.fee)} with Paystack
                  </button>
                )}
                {active && (
                  <button
                    className="py-2 font-semibold text-red-700"
                    disabled={busy}
                    onClick={() => respond(false)}
                  >
                    {r.status === "Proposed" ? "Decline new time" : "Withdraw request"}
                  </button>
                )}
              </div>
              {!active && (
                <>
                  <p>
                    No payment taken.{" "}
                    <Link
                      className="font-semibold text-teal-800 underline"
                      to={"/imaging?service=" + r.service_id}
                    >
                      Request another time
                    </Link>
                  </p>
                  {r.alternatives?.map((alt) => (
                    <Link
                      className="block font-semibold text-teal-800"
                      key={alt.service_id}
                      to={"/imaging?service=" + alt.service_id}
                    >
                      Try {alt.center_name} · {alt.location} →
                    </Link>
                  ))}
                </>
              )}
            </article>
          );
        })}
    </>
  );
}
