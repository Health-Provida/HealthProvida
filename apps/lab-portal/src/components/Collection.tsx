import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useLab } from "@/lib/lab-store";
import { type Sample, type Order, formatNaira, sampleStatusLabel } from "@/lib/lab-data";
import { wat, rpc, edge, download, message, type Visit } from "@/lib/lab-workflow";

export function Requests() {
  const { requests } = useLab();
  if (!requests.length) return null;
  return (
    <section className="space-y-3 mb-6">
      <h2 className="text-xl">Booking requests · {requests.length}</h2>
      {requests.map((v) => (
        <Request key={v.id} visit={v} />
      ))}
    </section>
  );
}
function Request({ visit: v }: { visit: Visit }) {
  const { owner } = useAuth();
  const { refresh } = useLab();
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("accept");
  const [method, setMethod] = useState(v.method);
  return (
    <details className="lab-box">
      <summary className="cursor-pointer font-semibold">
        {v.site} · {v.method === "home" ? "Home collection" : "Walk-in"} ·{" "}
        {v.state === "Requested"
          ? (v.escalated ? "Escalated · " : "") + "Reply by " + wat(v.deadline)
          : v.state}
      </summary>
      <p>
        {wat(v.starts)} – {wat(v.ends)} · Alternative {v.alternative || "not supplied"}
      </p>
      {v.address && (
        <p>
          {v.address} · {v.area}
        </p>
      )}
      <ul>
        {v.quote.lines.map((t) => (
          <li key={t.name}>
            {t.name} · {t.preparation}
          </li>
        ))}
      </ul>
      <p>
        {v.payment} · {formatNaira(v.quote.total)} including {formatNaira(v.quote.fee)} collection
      </p>
      {v.state === "Requested" && (
        <form
          className="lab-form mt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await rpc("lab_respond", {
                visit_id: v.id,
                decision: action,
                proposal: f.get("time") ? f.get("time") + ":00+01:00" : null,
                note: f.get("reason"),
                new_fee: f.get("fee") || null,
                new_method: method,
                quoted_prices: Object.fromEntries(
                  v.quote.lines
                    .filter((t) => f.has("price" + t.id))
                    .map((t) => [t.id, f.get("price" + t.id)]),
                ),
              });
              await refresh();
              toast.success("Response recorded");
            } catch (e) {
              toast.error(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Response
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="accept">Accept preferred window</option>
              <option value="propose">Propose a change</option>
              <option value="decline">Decline</option>
            </select>
          </label>
          {action === "propose" && (
            <>
              <label>
                Proposed start in WAT
                <input required type="datetime-local" name="time" />
              </label>
              <label>
                Proposed method
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="walkin">Walk-in</option>
                  <option value="home">Home collection</option>
                </select>
              </label>
              {owner &&
                v.quote.lines
                  .filter((t) => t.type !== "fixed")
                  .map((t) => (
                    <label key={t.id}>
                      {t.name} · Quote (₦)
                      <input
                        name={"price" + t.id}
                        type="number"
                        min=".01"
                        step=".01"
                        required
                        defaultValue={t.price}
                      />
                    </label>
                  ))}
              {method === "home" && owner && (
                <label>
                  Collection fee (₦)
                  <input
                    min="0"
                    type="number"
                    step=".01"
                    name="fee"
                    defaultValue={method === v.method ? v.quote.fee : undefined}
                  />
                </label>
              )}
            </>
          )}
          {action === "decline" && (
            <label>
              Reason
              <input required name="reason" />
            </label>
          )}
          <Button disabled={busy}>Send response</Button>
        </form>
      )}
    </details>
  );
}

export function Intake({ order: o }: { order: Order }) {
  const { branches } = useAuth();
  const { team, transition, refresh } = useLab();
  const v = o.visit;
  const [branch, setBranch] = useState(branches.length === 1 ? String(branches[0].id) : "");
  const [code, setCode] = useState("");
  async function referral(action: string) {
    try {
      const data = await edge<Blob>("lab-report", { action, id: v?.id });
      if (action === "referral") download(data, "doctor-request");
      else await refresh();
    } catch (e) {
      toast.error(message(e));
    }
  }
  if (["cancelled", "completed"].includes(o.status))
    return <p className="p-4">{o.cancelReason || "Results released"}</p>;
  return (
    <section className="lab-box space-y-4">
      <h2 className="text-xl">Reception</h2>
      {v && (
        <>
          <p>
            {v.path} booking · {o.branch} · {v.state} · {v.payment} · {v.cover}
          </p>
          {v.method === "home" && !v.checked_in && (
            <label className="lab-form">
              Assigned collector
              <select
                value={v.collector ?? ""}
                onChange={(e) => void transition(o, "assign", { collector: e.target.value })}
              >
                <option disabled value="">
                  Select collector
                </option>
                {team
                  .filter((t) => !t.branch || t.branch === v.branch)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name || t.email || t.id}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {v.checked_in ? (
            <p>Checked in · {wat(v.checked_in)}</p>
          ) : (
            <>
              <form
                className="lab-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await transition(o, "checkin", { code, branch })) setCode("");
                }}
              >
                <label>
                  Check-in location
                  <select required value={branch} onChange={(e) => setBranch(e.target.value)}>
                    <option value="">Select branch</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Scan pass or enter code
                  <input
                    required
                    maxLength={6}
                    pattern="[A-Za-z0-9]{6}"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    autoComplete="off"
                  />
                </label>
                <Button>Verify and check in</Button>
              </form>
              <details>
                <summary>Record attendance with evidence</summary>
                <p>From 15 minutes to 48 hours after the visit time.</p>
                <Reason
                  label="Record attendance"
                  submit={(reference) => transition(o, "attended", { reference })}
                />
              </details>
            </>
          )}
          {o.referral != null && o.status === "new" && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void referral("referral")}>
                Inspect doctor’s request
              </Button>
              <Button disabled={o.referral} onClick={() => void referral("confirm")}>
                {o.referral ? "Tests confirmed" : "Confirm requested tests"}
              </Button>
            </div>
          )}
        </>
      )}
      {o.acceptedAt && <p>Order accepted · {wat(o.acceptedAt)}</p>}
      <details>
        <summary>Cancel order</summary>
        <Reason
          label="Cancel order"
          submit={(reference) => transition(o, "cancel", { reference })}
        />
      </details>
    </section>
  );
}
function Reason({ submit, label }: { label: string; submit: (v: string) => Promise<boolean> }) {
  return (
    <form
      className="lab-form mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(String(new FormData(e.currentTarget).get("reason")));
      }}
    >
      <label>
        Reason or evidence
        <input required name="reason" />
      </label>
      <Button variant="outline">{label}</Button>
    </form>
  );
}
export function Specimen({ sample: s, order: o }: { sample: Sample; order: Order }) {
  const { transition, results } = useLab();
  const [reference, setReference] = useState("");
  const result = results.find((r) => r.orderId === o.id && r.test === s.test);
  return (
    <div className="lab-box flex flex-wrap gap-4 justify-between items-center">
      <div>
        <Link className="font-semibold text-primary" to={"/orders/" + o.id}>
          {o.patientName} · {s.test}
        </Link>
        <p>
          <code>{s.reference}</code> · {sampleStatusLabel[s.status]} · {o.branch} ·{" "}
          {o.collectionDate}
        </p>
        {s.specimen && (
          <p>
            {s.specimen} · {s.collectedAt && wat(s.collectedAt)}
          </p>
        )}
      </div>
      {s.status === "awaiting" &&
        (o.visit && !o.visit.checked_in ? (
          <Link to={"/orders/" + o.id}>Check in first</Link>
        ) : (
          <form
            className="lab-form"
            onSubmit={(e) => {
              e.preventDefault();
              void transition(o, "collect", { sample: s.id, reference });
            }}
          >
            <label>
              Specimen reference
              <input required value={reference} onChange={(e) => setReference(e.target.value)} />
            </label>
            <Button>Record collection</Button>
          </form>
        ))}
      {s.status === "collected" && (
        <Button onClick={() => void transition(o, "process", { sample: s.id })}>
          Start processing
        </Button>
      )}
      {result && (
        <Button asChild variant="outline">
          <Link to={"/results/" + result.id}>Open report</Link>
        </Button>
      )}
    </div>
  );
}
