import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/context/AuthContext";
import { checkout } from "@/utils/paystack";
import {
  labRpc,
  labFile,
  naira,
  wat,
  input,
  button,
  panel,
  errorMessage,
  type Quote,
} from "@/utils/diagnostics";
type Visit = {
  id: string;
  lab: string;
  site: string;
  method: string;
  location: string;
  address?: string;
  area?: string;
  code?: string;
  starts: string;
  ends: string;
  quote: Quote;
  proposed?: { starts: string; quote: Quote; method: string; areas: string[] };
  state: string;
  path: string;
  payment: string;
  reason?: string;
  milestone?: string;
  reviewed: boolean;
  collected: number;
  alternatives?: { org: number; site: string; lab: string; branch: number }[];
  referral: boolean;
};
function VisitCard({ v, refresh }: { v: Visit; refresh: () => unknown }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function act(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await task();
      await refresh();
      setSuccess("Update recorded.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const decision = (decision: string, note?: string) =>
    act(() => labRpc("lab_respond", { visit_id: v.id, decision, note }));
  const proposal = v.state === "Awaiting patient decision" && v.proposed;
  return (
    <article className={panel}>
      <h3 className="text-lg font-semibold">
        {v.lab} · {v.site}
      </h3>
      <p>
        {v.path} · {v.method === "home" ? "Home collection" : "Walk-in"} · {v.state} · {v.payment}
      </p>
      <p>
        {wat(v.starts)} – {wat(v.ends)} · {v.address || v.location}
      </p>
      <p>
        {v.quote.lines.map((t) => t.name).join(", ")} · {naira(v.quote.total)} including collection{" "}
        {naira(v.quote.fee)} and margin {naira(v.quote.margin)}
      </p>
      {v.reason && <p>{v.reason}</p>}
      {v.code && v.state === "Confirmed" && (
        <div className="flex flex-wrap items-center gap-5">
          <QRCodeSVG value={v.code} size={96} />
          <strong className="font-mono text-xl">{v.code}</strong>
          <p>
            {v.milestone === "new"
              ? "Placed"
              : v.milestone === "awaiting_sample"
                ? "Accepted"
                : "Processing"}{" "}
            · {v.collected} of {v.quote.lines.length} specimens collected
          </p>
        </div>
      )}
      {v.milestone === "new" &&
        v.state === "Confirmed" &&
        (v.referral ? (
          <p>Doctor’s request attached</p>
        ) : (
          <label className="block">
            Attach a doctor’s request before acceptance
            <input
              className={input}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const body = new FormData();
                body.set("action", "refer");
                body.set("id", v.id);
                body.set("file", file);
                void act(() => labFile(body));
              }}
            />
          </label>
        ))}
      {proposal && (
        <div className="space-y-3">
          <p>
            Proposed {proposal.method === "home" ? "home collection" : "walk-in"} ·{" "}
            {wat(proposal.starts)} · Collection {naira(proposal.quote.fee)} · New total{" "}
            {naira(proposal.quote.total)}
          </p>
          {proposal.quote.lines.map((t) => (
            <p key={t.name}>
              {t.name} · {naira(t.price + t.margin)}
            </p>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act(() =>
                labRpc("lab_respond", {
                  visit_id: v.id,
                  decision: "accept",
                  home_address: f.get("address"),
                  home_district: f.get("district"),
                }),
              );
            }}
          >
            {proposal.method === "home" && v.method !== "home" && (
              <>
                <label>
                  Home address
                  <input className={input} name="address" required minLength={5} />
                </label>
                <label>
                  District
                  <select className={input} name="district" required>
                    {proposal.areas.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <button disabled={busy} className={button}>
              Agree to this method, time and quote
            </button>
          </form>
          <button
            disabled={busy}
            onClick={() => void decision("decline", "Patient declined the proposal")}
          >
            Decline proposal
          </button>
        </div>
      )}
      {["Checkout", "Ready for checkout"].includes(v.state) && (
        <button
          className={button}
          disabled={busy}
          onClick={() =>
            void act(() =>
              checkout({ visitId: v.id, expectedAmount: v.quote.total, serviceType: "lab" }),
            )
          }
        >
          Pay {naira(v.quote.total)} to confirm
        </button>
      )}
      {v.alternatives?.map((a) => (
        <Link
          className="block underline"
          key={a.branch}
          to={"/laboratories?lab=" + a.org + "&branch=" + a.branch + "&method=" + v.method}
        >
          Try {a.lab} · {a.site}
        </Link>
      ))}
      {v.state === "Completed" && (
        <>
          <Link className="underline" to="/results">
            Open private results
          </Link>
          {!v.reviewed && (
            <details>
              <summary>Rate your visit</summary>
              <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const { comment, ...ratings } = Object.fromEntries(new FormData(e.currentTarget));
                  void act(() =>
                    labRpc("lab_feedback", {
                      visit_id: v.id,
                      ratings: Object.fromEntries(Object.entries(ratings).filter(([, x]) => x)),
                      message: comment,
                    }),
                  );
                }}
              >
                {[
                  "Overall",
                  "Wait time",
                  "Communication",
                  "Cleanliness",
                  "Price accuracy",
                  "Staff friendliness",
                  "Quality of care",
                ].map((k) => (
                  <label key={k}>
                    {k}
                    <select className={input} name={k} required={k === "Overall"}>
                      <option value="">Unrated</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  Public review
                  <textarea className={input} name="comment" />
                </label>
                <button disabled={busy} className={button}>
                  Submit review
                </button>
              </form>
            </details>
          )}
        </>
      )}
      <details>
        <summary>Report a problem or safety concern</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const message = new FormData(e.currentTarget).get("message");
            void act(() =>
              labRpc("lab_feedback", { visit_id: v.id, ratings: {}, message, concern: true }),
            );
          }}
        >
          <textarea className={input} aria-label="Support message" name="message" required />
          <button className={button} disabled={busy}>
            Contact support
          </button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {success && <p role="status">{success}</p>}
    </article>
  );
}
export function LabVisits() {
  const { user } = useAuth();
  const visits = useQuery({
    queryKey: ["lab-visits", user?.id],
    enabled: !!user,
    gcTime: 0,
    refetchInterval: 8000,
    queryFn: () => labRpc<Visit[]>("my_lab_visits"),
  });
  return (
    <section className="space-y-4 mb-6">
      <div className="flex flex-wrap justify-between gap-4">
        <h2 className="text-xl font-bold">Laboratory visits</h2>
        <Link className="font-semibold text-emerald-800" to="/laboratories">
          Book tests
        </Link>
      </div>
      {visits.error && (
        <p role="alert">
          Unable to check laboratory visits.{" "}
          <button onClick={() => void visits.refetch()}>Retry</button>
        </p>
      )}
      {visits.data?.map((v) => (
        <VisitCard key={v.id} v={v} refresh={visits.refetch} />
      ))}
    </section>
  );
}
