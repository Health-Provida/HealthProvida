import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { db, check } from "../lib/api";
import {
  initial,
  validate,
  type Application,
} from "../../../../supabase/functions/imaging-registration/model";
import { Branches, Organization, Services } from "../components/RegistrationSteps";
import "./registration.css";

const titles = [
  "Imaging center details",
  "Branches and hours",
  "Imaging modalities and services",
  "Review and submit",
];
const hints = [
  "Tell us about your diagnostic imaging organization and the primary person managing this application.",
  "Start with your main branch, then add any additional locations and their operating hours.",
  "Select the modalities your center offers, then add services and prices.",
  "Check your application before submitting it to Health Provida. Each branch is reviewed separately.",
];
type User = { id: string; email: string };
async function applications(id: string) {
  const data = await check(
    db()
      .from("provider_applications")
      .select(
        "id,practitioner_name,status,admin_notes,created_at,requested_changes,operating_hours",
      )
      .eq("applicant_id", id)
      .eq("practitioner_type", "Diagnostic Center")
      .order("created_at", { ascending: false }),
  );
  return (data ?? []).filter((row) => row.operating_hours?.[7]?.imaging?.version === 1);
}
async function upload(id: string, file: File) {
  const ext = (
    { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" } as Record<string, string>
  )[file.type];
  if (!ext || !file.size || file.size > 5242880)
    throw new Error("Choose a PDF, PNG or JPEG up to 5 MB.");
  const path = id + "/" + crypto.randomUUID() + "." + ext;
  await check(db().storage.from("registration-documents").upload(path, file));
  return path;
}
function restore(user: User) {
  try {
    const draft = JSON.parse(localStorage.getItem("imaging:v1:" + user.id) || "null");
    if (draft?.a?.branches?.length && draft.id)
      return draft as { a: Application; id: string; step: number };
  } catch {
    /* Storage may be unavailable. */
  }
  return { a: initial(user.email), step: 0, id: crypto.randomUUID() };
}
export default function Registration({ user, signOut }: { user: User; signOut: () => void }) {
  const [draft] = useState(() => restore(user));
  const [a, set] = useState(draft.a);
  const [requestId, setRequestId] = useState(draft.id);
  const [step, setStep] = useState(draft.step);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [again, reapply] = useState(!!draft.a.name);
  const cache = useQueryClient();
  const list = useQuery({
    queryKey: ["imaging-applications", user.id],
    queryFn: () => applications(user.id),
    refetchInterval: 30000,
  });
  const patch = (v: Partial<Application>) => set((old) => ({ ...old, ...v }));
  const key = "imaging:v1:" + user.id;
  const go = (n: number) => {
    setError("");
    setStep(n);
    window.scrollTo(0, 0);
  };
  function save() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ id: requestId, a: { ...a, consent: false, authorized: false }, step }),
      );
      toast.success("Saved in this browser. Return with the same account to resume.");
    } catch {
      setError("This browser cannot save drafts. You can still submit.");
    }
  }
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    for (let i = 0; i <= step; i++) {
      const message = validate(a, i);
      if (message) {
        go(i);
        setError(message);
        return;
      }
    }
    if (step < 3) {
      go(step + 1);
      return;
    }
    await run(async () => {
      const { data, error } = await db().functions.invoke("imaging-registration", {
        body: { id: requestId, action: "submit", application: a },
      });
      if (error || !data?.id) {
        const details = await error?.context?.json?.().catch(() => null);
        throw new Error(
          details?.error ||
            "Submission could not be confirmed. Your entries are still here. Retry to check or submit.",
        );
      }
      try {
        localStorage.removeItem(key);
      } catch {
        /* already submitted */
      }
      reapply(false);
      set(initial(user.email));
      setRequestId(crypto.randomUUID());
      go(0);
      await list.refetch();
      toast.success("Application submitted");
    });
  }
  const rows = list.data ?? [];
  const pending = rows.some((r) => r.status === "pending");
  const status = !!rows.length && (!again || pending);
  const steps = { a, patch };
  return (
    <div className="registration">
      <header>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-5 py-4">
          <Link to="/" className="mr-auto">
            <img
              className="w-36 sm:w-44"
              src={import.meta.env.BASE_URL + "health-provida-logo.png"}
              alt="Health Provida"
            />
          </Link>
          {!status && list.isSuccess && (
            <button disabled={busy} onClick={save}>
              <Bookmark size={17} /> Save progress
            </button>
          )}
          <span className="hidden md:inline">{user.email}</span>
          <button disabled={busy} onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8 md:py-12">
        {list.isPending ? (
          <p>Checking applications…</p>
        ) : list.isError && !list.data ? (
          <button onClick={() => list.refetch()}>Could not load applications. Retry</button>
        ) : status ? (
          <>
            <h1>Application status</h1>
            {rows.map((row) => {
              const correction = row.requested_changes?.registration;
              const approved = row.status === "approved";
              return (
                <section key={row.id}>
                  <h2>{row.practitioner_name}</h2>
                  <div className="flex gap-2 items-center font-semibold text-emerald-800">
                    {approved && <CheckCircle2 />}
                    {approved
                      ? "Approved"
                      : correction
                        ? "Action required"
                        : row.status === "rejected"
                          ? "Not approved"
                          : "Application submitted · Pending verification"}
                  </div>
                  <p>
                    Submitted {new Date(row.created_at).toLocaleDateString("en-NG")} · Ref {row.id}
                  </p>
                  {row.admin_notes && <p>{String(row.admin_notes)}</p>}
                  {correction && (
                    <label>
                      Registration document · {String(correction.reason)}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void run(async () => {
                            const path = await upload(user.id, file);
                            await check(
                              db().rpc("replace_application_file", {
                                app_id: row.id,
                                slot: "registration",
                                request_id: correction.id,
                                object_name: path,
                              }),
                            );
                            await list.refetch();
                            toast.success("Replacement submitted");
                          });
                        }}
                      />
                    </label>
                  )}
                  {approved && (
                    <Link
                      className="action mt-4"
                      to="/dashboard"
                      onClick={() =>
                        void cache.invalidateQueries({ queryKey: ["centers", user.id] })
                      }
                    >
                      Go to dashboard <ArrowRight size={18} />
                    </Link>
                  )}
                </section>
              );
            })}
            <div className="flex flex-wrap gap-5">
              <Link to="/">Return to homepage</Link>
              <a href="/contact">Contact support</a>
              <button onClick={() => list.refetch()}>Refresh status</button>
              {!pending && <button onClick={() => reapply(true)}>Start another application</button>}
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <fieldset disabled={busy}>
              <ol className="mb-8 hidden md:flex justify-between gap-3">
                {titles.map((t, i) => (
                  <li key={t} className={i <= step ? "active" : ""}>
                    <span>{i < step ? <Check size={16} /> : i + 1}</span>
                    {t}
                  </li>
                ))}
              </ol>
              <p className="font-semibold text-emerald-800">Step {step + 1} of 4</p>
              <h1>{titles[step]}</h1>
              <p>{hints[step]}</p>
              {step === 0 ? (
                <Organization {...steps} />
              ) : step === 1 ? (
                <Branches {...steps} />
              ) : step === 2 ? (
                <Services {...steps} />
              ) : (
                <>
                  {titles.slice(0, 3).map((title, i) => (
                    <section key={title}>
                      <div className="flex justify-between">
                        <h2>{title}</h2>
                        <button type="button" onClick={() => go(i)}>
                          Edit
                        </button>
                      </div>
                      {i === 0 ? (
                        <>
                          <strong>
                            {a.name} · {a.number}
                          </strong>
                          <p>
                            {a.type === "Other" ? a.otherType : a.type} {a.website}
                          </p>
                          <p>
                            {a.contact} {a.role} · {a.email} · {a.phone}
                          </p>
                        </>
                      ) : i === 1 ? (
                        a.branches.map((b) => (
                          <details key={b.name} className="py-2">
                            <summary>
                              {b.name} · {b.city}
                            </summary>
                            <p>
                              {[
                                b.street,
                                b.landmark,
                                b.lga,
                                b.city,
                                b.state,
                                b.phone,
                                b.email,
                                b.latitude,
                                b.longitude,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </p>
                            {b.hours.map((h) => (
                              <p key={h.day}>
                                {h.day} · {h.isOpen ? h.openTime + " – " + h.closeTime : "Closed"}
                              </p>
                            ))}
                          </details>
                        ))
                      ) : (
                        <>
                          {a.services.map((s) => (
                            <p key={s.name}>
                              {s.category} · {s.name} · ₦{Number(s.price).toLocaleString("en-NG")} ·{" "}
                              {s.duration} min
                            </p>
                          ))}
                          <p>
                            {a.scheduled && "Scheduled appointments · "}
                            {a.walkIn && "Walk-ins · "}
                            {a.turnaround}
                          </p>
                          <p>
                            {a.contrast} {a.preparation}
                          </p>
                        </>
                      )}
                    </section>
                  ))}
                  <section className="space-y-4">
                    <h2>Verification documentation</h2>
                    <p>Optional at submission. PDF, PNG or JPEG up to 5 MB each.</p>
                    {(["registration", "identity"] as const).map((k) => (
                      <label key={k}>
                        {k === "registration"
                          ? "Facility registration document"
                          : "Authorized representative identity document"}{" "}
                        {a[k] && "· Uploaded ✓"}
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file)
                              void run(async () => patch({ [k]: await upload(user.id, file) }));
                          }}
                        />
                      </label>
                    ))}
                  </section>
                  <section className="space-y-4">
                    <h2>Declarations and consent</h2>
                    <label>
                      <input
                        type="checkbox"
                        required
                        checked={a.authorized}
                        onChange={(e) => patch({ authorized: e.target.checked })}
                      />{" "}
                      I confirm the information is accurate and I am authorized to register this
                      imaging center.
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        required
                        checked={a.consent}
                        onChange={(e) => patch({ consent: e.target.checked })}
                      />{" "}
                      I agree to Health Provida’s{" "}
                      <a href="/terms" target="_blank">
                        Terms and Conditions
                      </a>
                      ,{" "}
                      <a href="/privacy" target="_blank">
                        Privacy Policy
                      </a>{" "}
                      and Data Processing Agreement.
                    </label>
                    <p>
                      Health Provida will review each location before it becomes publicly
                      discoverable.
                    </p>
                  </section>
                </>
              )}
              <div className="my-6 flex justify-between gap-3">
                {step ? (
                  <button type="button" onClick={() => go(step - 1)}>
                    <ArrowLeft size={18} /> Back
                  </button>
                ) : (
                  <Link to="/">Back to overview</Link>
                )}
                <button className="action" type="submit">
                  {busy ? "Working…" : step === 3 ? "Submit application" : "Continue"}
                  <ArrowRight size={18} />
                </button>
              </div>
            </fieldset>
          </form>
        )}
        {error && (
          <div role="alert" className="sticky bottom-4 bg-red-50 text-red-800 p-4 rounded-xl">
            {error}
          </div>
        )}
      </main>
    </div>
  );
}
