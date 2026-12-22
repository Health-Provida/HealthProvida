import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { invoke } from "../lib/access";
import { db, check } from "../lib/api";
import {
  initial,
  evidence,
  agreements,
  type Evidence,
  type Requirements,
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
type Entry = {
  id: string;
  status: string;
  draft: Application;
  step: number;
  reason?: string;
  flags?: string[];
  updated_at: string;
  clinic_id?: number;
};
const registration = <T,>(action: string, body = {}) =>
  invoke<T>("imaging-registration", { action, ...body });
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
function unsigned(a: Application) {
  return { ...a, authorized: false, consent: false, versions: { terms: "", fees: "", data: "" } };
}
export default function Registration({ user, signOut }: { user: User; signOut: () => void }) {
  const list = useQuery({
    queryKey: ["imaging-applications", user.id],
    queryFn: () => registration<{ entries: Entry[]; rules: Requirements }>("list"),
    refetchInterval: 30000,
  });
  if (!list.data)
    return (
      <main className="registration p-8">
        {list.isError ? (
          <button onClick={() => list.refetch()}>Could not load applications. Retry</button>
        ) : (
          "Checking applications…"
        )}{" "}
        <button onClick={signOut}>Sign out</button>
      </main>
    );
  return (
    <ApplicationForm user={user} signOut={signOut} {...list.data} refresh={() => list.refetch()} />
  );
}
function ApplicationForm({
  user,
  signOut,
  entries,
  rules,
  refresh,
}: {
  user: User;
  signOut: () => void;
  entries: Entry[];
  rules: Requirements;
  refresh: () => Promise<unknown>;
}) {
  const draft = entries.find((r) => r.status === "Draft");
  const [a, set] = useState(() => unsigned(draft?.draft ?? initial(user.email)));
  const [requestId, setRequestId] = useState<string>(() => draft?.id ?? crypto.randomUUID());
  const [step, setStep] = useState(draft?.step ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [again, reapply] = useState(!!draft);
  const cache = useQueryClient();
  const patch = (v: Partial<Application>) => set((old) => ({ ...old, ...v }));

  const go = (n: number) => {
    setError("");
    setStep(n);
    window.scrollTo(0, 0);
  };
  function save() {
    void run(async () => {
      await registration("save", { id: requestId, application: unsigned(a), step });
      toast.success("Progress saved. Sign in to resume on any device.");
    });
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
      const message = validate(a, i, rules);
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
      reapply(false);
      set(initial(user.email));
      setRequestId(crypto.randomUUID());
      go(0);
      await refresh();
      toast.success("Application submitted");
    });
  }
  const rows = entries.filter((r) => r.status !== "Draft");
  const pending = rows.some((r) =>
    ["Submitted", "Site visit scheduled", "Awaiting approval"].includes(r.status),
  );
  const status = !!rows.length && !again;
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
          {!status && (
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
      <main className="mx-auto max-w-4xl px-5 py-8 md:py-12">
        {status ? (
          <>
            <h1>Application status</h1>
            {rows.map((row) => {
              const approved = row.status === "Verified";
              return (
                <section key={row.id}>
                  <h2>
                    {row.draft.name} · {row.draft.branches[0].name}
                  </h2>
                  <div className="flex gap-2 items-center font-semibold text-emerald-800">
                    {approved && <CheckCircle2 />}
                    {row.status === "Submitted"
                      ? "Application submitted · Pending verification"
                      : row.status}
                  </div>
                  <p>
                    Updated {new Date(row.updated_at).toLocaleDateString("en-NG")} · Ref {row.id}
                  </p>
                  <p>{row.reason}</p>
                  {row.flags?.length ? <p>Review {row.flags.join(", ")}</p> : null}
                  {row.status === "More information needed" && (
                    <button
                      onClick={() => {
                        set(unsigned(row.draft));
                        setRequestId(row.id);
                        go(0);
                        reapply(true);
                      }}
                    >
                      Correct flagged items
                    </button>
                  )}
                  {["Rejected", "Delisted"].includes(row.status) && (
                    <button
                      type="button"
                      className="action mt-4"
                      onClick={() => {
                        set(unsigned(row.draft));
                        setRequestId(crypto.randomUUID());
                        reapply(true);
                        go(0);
                      }}
                    >
                      Reapply with updated details
                    </button>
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
              <button onClick={() => refresh()}>Refresh status</button>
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
                    <p>
                      Upload a PDF, PNG or JPEG up to 5 MB. Photos require approval before
                      publication.
                    </p>
                    {(Object.keys(evidence) as Evidence[]).map((k) => (
                      <label key={k}>
                        {evidence[k]} {rules.required.includes(k) ? "(required)" : "(optional)"}{" "}
                        {a[k] && "· Uploaded ✓"}
                        <input
                          type="file"
                          accept={k === "photo" ? ".jpg,.jpeg,.png" : ".pdf,.jpg,.jpeg,.png"}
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
                    {(Object.keys(agreements) as (keyof typeof agreements)[]).map((k) => (
                      <label key={k}>
                        <input
                          type="checkbox"
                          required
                          checked={a.versions[k] === rules.versions[k]}
                          onChange={(e) =>
                            patch({
                              versions: {
                                ...a.versions,
                                [k]: e.target.checked ? rules.versions[k] : "",
                              },
                            })
                          }
                        />{" "}
                        I sign the{" "}
                        <a
                          target="_blank"
                          rel="noreferrer"
                          href={
                            { terms: "/terms", fees: "/payment-terms", data: "/privacy" }[k] +
                            "?agreement=" +
                            k +
                            "&version=" +
                            encodeURIComponent(rules.versions[k])
                          }
                        >
                          {agreements[k]} · {rules.versions[k]}
                        </a>
                      </label>
                    ))}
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
