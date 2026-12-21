import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  application,
  branch,
  departments,
  tests,
  submitApplication,
  type Application,
} from "@/lib/application";
import "./onboarding.css";

const steps = [
  "Laboratory details",
  "Branches and hours",
  "Tests and services",
  "Review and submit",
];
const types = [
  "Multi-specialty Diagnostic Centre",
  "Clinical Pathology Laboratory",
  "Hospital-based Laboratory",
  "Specialist Reference Laboratory",
];
const phonePattern = String.raw`\+?[0-9][0-9 ]{6,18}[0-9]`;
function field(
  label: string,
  value: string,
  change: (v: string) => void,
  type = "text",
  required = true,
) {
  return (
    <label>
      {label}
      {required ? " *" : " (optional)"}
      <input
        value={value}
        type={type}
        required={required}
        maxLength={300}
        pattern={
          type === "tel"
            ? phonePattern
            : type === "url"
              ? "https?://.+"
              : type === "text"
                ? ".*\\S.*"
                : undefined
        }
        title={
          type === "tel"
            ? "Enter a phone number with digits, spaces and an optional leading +"
            : undefined
        }
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export default function Register() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <p role="status" className="p-8">
        Checking your account…
      </p>
    );
  return user ? (
    <Wizard key={user.id} id={user.id} email={user.email ?? ""} />
  ) : (
    <Navigate replace to="/login?next=register" />
  );
}
function Wizard({ id, email }: { id: string; email: string }) {
  const [form, setForm] = useState(() => application(email));
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ email: string; existing: boolean }>();
  const [search, setSearch] = useState("");
  const catalog = form.test_catalog;
  function update(patch: Partial<Application>) {
    setForm({ ...form, ...patch });
  }
  function changeBranch(i: number, patch: Partial<ReturnType<typeof branch>>) {
    update({ branches: form.branches.map((b, j) => (i === j ? { ...b, ...patch } : b)) });
  }
  function go(n: number) {
    setStep(n);
    setError("");
    window.scrollTo(0, 0);
  }
  function choices(options: string[], key: "selected_categories" | "selected_tests") {
    const selected = catalog[key];
    return (
      <div className="fields">
        {options.map((item) => (
          <label className="rounded-lg border p-3 has-checked:bg-emerald-50" key={item}>
            <input
              type="checkbox"
              checked={selected.includes(item)}
              onChange={(e) =>
                update({
                  test_catalog: {
                    ...catalog,
                    [key]: e.target.checked
                      ? [...selected, item]
                      : selected.filter((t) => t !== item),
                  },
                })
              }
            />{" "}
            {item}
          </label>
        ))}
      </div>
    );
  }
  async function advance(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (
      step === 1 &&
      form.branches.some(
        (b) =>
          !b.operating_hours.some((h) => h.isOpen) ||
          b.operating_hours.some((h) => h.isOpen && h.openTime >= h.closeTime),
      )
    )
      return setError(
        "Each branch needs an open day and a closing time later than its opening time.",
      );
    if (
      step === 2 &&
      !catalog.selected_categories.length &&
      !catalog.selected_tests.length &&
      !catalog.custom_tests.length
    )
      return setError("Choose a department or test, or add a custom test.");
    if (step < 3) {
      go(editing ? 3 : step + 1);
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      setReceipt(await submitApplication(form, id));
      go(0);
    } catch {
      setError("We couldn’t confirm submission. Your entries are still here. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  function edit(n: number) {
    return (
      <button
        type="button"
        className="float-right"
        onClick={() => {
          setEditing(true);
          go(n);
        }}
      >
        Edit
      </button>
    );
  }
  return (
    <div className="onboard">
      <header>
        <div className="wrap flex justify-between items-center gap-4 py-5">
          <Link to="/">
            <img
              width="164"
              src={import.meta.env.BASE_URL + "health-provida-logo.png"}
              alt="HealthProvida"
            />
          </Link>
          {!receipt && (
            <nav className="hidden lg:flex gap-5">
              {steps.map((s, i) => (
                <span
                  key={s}
                  aria-current={step === i ? "step" : undefined}
                  className={i === step ? "text-emerald-800 font-bold" : "text-gray-500"}
                >
                  {i + 1} · {s}
                </span>
              ))}
            </nav>
          )}
          <span className="max-w-44 truncate">{email}</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        {receipt ? (
          <article className="text-center">
            <CheckCircle2 className="mx-auto text-emerald-700" size={48} />
            <h2>{receipt.existing ? "Application already pending" : "Application submitted"}</h2>
            <p>
              {receipt.existing
                ? "Your earlier application is awaiting review. These changes weren’t sent. "
                : ""}
              The HealthProvida team will contact you at {receipt.email}.
            </p>
            <Link className="action mt-6" to="/">
              Return to homepage
            </Link>
          </article>
        ) : (
          <form onSubmit={advance}>
            <small>Step {step + 1} of 4</small>
            <progress className="w-full accent-emerald-700" value={step + 1} max={4} />
            <h1 className="text-3xl">{steps[step]}</h1>
            <div key={step} className="space-y-5">
              {step === 0 && (
                <>
                  <article>
                    <h3>Organisation details</h3>
                    <div className="fields">
                      {field("Laboratory name", form.lab_name, (v) => update({ lab_name: v }))}
                      {field("Registration number", form.registration_number, (v) =>
                        update({ registration_number: v }),
                      )}
                      <label>
                        Laboratory type (optional)
                        <select
                          value={form.lab_type}
                          onChange={(e) => update({ lab_type: e.target.value })}
                        >
                          <option value="">Choose a type</option>
                          {types.map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </label>
                      {field("Website", form.website, (v) => update({ website: v }), "url", false)}
                    </div>
                  </article>
                  <article>
                    <h3>Primary contact details</h3>
                    <div className="fields">
                      {field("Primary contact name", form.contact_person_name, (v) =>
                        update({ contact_person_name: v }),
                      )}
                      {field("Contact email", form.email, (v) => update({ email: v }), "email")}
                      {field("Contact phone", form.phone, (v) => update({ phone: v }), "tel")}
                    </div>
                  </article>
                </>
              )}
              {step === 1 && (
                <>
                  {form.branches.map((b, i) => (
                    <article key={i}>
                      {i > 0 && (
                        <button
                          type="button"
                          className="float-right"
                          onClick={() =>
                            update({ branches: form.branches.filter((_, j) => j !== i) })
                          }
                        >
                          Remove branch
                        </button>
                      )}
                      <h3>{i ? "Branch " + (i + 1) : "Main branch"}</h3>
                      <div className="fields">
                        {field("Branch name", b.name, (v) => changeBranch(i, { name: v }))}
                        {field(
                          "Branch phone",
                          b.phone,
                          (v) => changeBranch(i, { phone: v }),
                          "tel",
                          false,
                        )}
                        {field("Street address", b.address, (v) => changeBranch(i, { address: v }))}
                        {field("City", b.city, (v) => changeBranch(i, { city: v }))}
                        {field("State", b.state, (v) => changeBranch(i, { state: v }))}
                      </div>
                      <h3>Operating hours</h3>
                      {b.operating_hours.map((h, k) => {
                        const change = (patch: Partial<typeof h>) =>
                          changeBranch(i, {
                            operating_hours: b.operating_hours.map((hour, j) =>
                              j === k ? { ...h, ...patch } : hour,
                            ),
                          });
                        return (
                          <div
                            className="grid grid-cols-2 sm:grid-cols-3 items-center gap-2 mb-3"
                            key={h.day}
                          >
                            <label className="col-span-2 sm:col-span-1">
                              <input
                                type="checkbox"
                                checked={h.isOpen}
                                onChange={(e) => change({ isOpen: e.target.checked })}
                              />{" "}
                              {h.day}
                              {!h.isOpen && " · Closed"}
                            </label>
                            {(["openTime", "closeTime"] as const).map((key) => (
                              <input
                                key={key}
                                aria-label={h.day + (key === "openTime" ? " opens" : " closes")}
                                type="time"
                                disabled={!h.isOpen}
                                required
                                value={h[key]}
                                onChange={(e) => change({ [key]: e.target.value })}
                              />
                            ))}
                          </div>
                        );
                      })}
                    </article>
                  ))}
                  <button
                    type="button"
                    onClick={() => update({ branches: [...form.branches, branch()] })}
                  >
                    + Add another branch
                  </button>
                </>
              )}
              {step === 2 && (
                <>
                  <article>
                    <h3>Departments offered</h3>
                    {choices(departments, "selected_categories")}
                  </article>
                  <article>
                    <h3>Common tests</h3>
                    <input
                      type="search"
                      aria-label="Filter tests"
                      placeholder="Filter tests…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <div className="mt-4">
                      {choices(
                        tests.filter((t) => t.toLowerCase().includes(search.trim().toLowerCase())),
                        "selected_tests",
                      )}
                    </div>
                  </article>
                  <article>
                    <h3>Custom tests</h3>
                    {catalog.custom_tests.map((t, i) => {
                      const change = (patch: Partial<typeof t>) =>
                        update({
                          test_catalog: {
                            ...catalog,
                            custom_tests: catalog.custom_tests.map((item, j) =>
                              j === i ? { ...item, ...patch } : item,
                            ),
                          },
                        });
                      return (
                        <div className="fields mb-5" key={i}>
                          {field("Test name", t.name, (v) => change({ name: v }))}
                          <label>
                            Category
                            <select
                              value={t.category}
                              onChange={(e) => change({ category: e.target.value })}
                            >
                              {departments.map((d) => (
                                <option key={d}>{d}</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Price (₦) *
                            <input
                              type="number"
                              min="0"
                              max="99999999.99"
                              step="0.01"
                              required
                              value={t.price}
                              onChange={(e) => change({ price: e.target.value })}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              update({
                                test_catalog: {
                                  ...catalog,
                                  custom_tests: catalog.custom_tests.filter((_, j) => j !== i),
                                },
                              })
                            }
                          >
                            Remove test
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          test_catalog: {
                            ...catalog,
                            custom_tests: [
                              ...catalog.custom_tests,
                              { name: "", price: "", category: departments[0] },
                            ],
                          },
                        })
                      }
                    >
                      + Add a custom test
                    </button>
                  </article>
                  <article className="fields">
                    <label>
                      Home sample collection
                      <select
                        value={String(form.home_collection)}
                        onChange={(e) => update({ home_collection: e.target.value === "true" })}
                      >
                        <option value="false">Not available</option>
                        <option value="true">Available</option>
                      </select>
                    </label>
                    <label>
                      Average result turnaround time
                      <select
                        value={form.turnaround_time_hours}
                        onChange={(e) => update({ turnaround_time_hours: Number(e.target.value) })}
                      >
                        <option value={6}>Same day (2–6 hours)</option>
                        <option value={24}>Within 24 hours</option>
                        <option value={48}>24–48 hours</option>
                      </select>
                    </label>
                  </article>
                </>
              )}
              {step === 3 && (
                <fieldset disabled={busy} className="space-y-4 min-w-0">
                  <article>
                    {edit(0)}
                    <h3>Laboratory details</h3>
                    <p>
                      {[form.lab_name, form.registration_number, form.lab_type, form.website]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p>
                      {form.contact_person_name} · {form.email} · {form.phone}
                    </p>
                  </article>
                  <article>
                    {edit(1)}
                    <h3>Branches and hours</h3>
                    {form.branches.map((b, i) => (
                      <div key={i} className="mb-3">
                        <p>
                          <strong>{b.name}</strong> ·{" "}
                          {[b.address, b.city, b.state, b.phone].filter(Boolean).join(", ")}
                        </p>
                        <p>
                          {b.operating_hours
                            .map(
                              (h) =>
                                h.day +
                                " " +
                                (h.isOpen ? h.openTime + "–" + h.closeTime : "closed"),
                            )
                            .join(", ")}
                        </p>
                      </div>
                    ))}
                  </article>
                  <article>
                    {edit(2)}
                    <h3>Tests and services</h3>
                    <p>{[...catalog.selected_categories, ...catalog.selected_tests].join(", ")}</p>
                    {catalog.custom_tests.map((t, i) => (
                      <p key={i}>
                        {t.name} · {t.category} · ₦{t.price}
                      </p>
                    ))}
                    <p>
                      Home collection {form.home_collection ? "available" : "unavailable"} · Within{" "}
                      {form.turnaround_time_hours} hours
                    </p>
                  </article>
                </fieldset>
              )}
            </div>
            {error && (
              <div className="mt-5 text-red-800" role="alert">
                {error}
              </div>
            )}
            <div className="flex flex-wrap gap-4 justify-between items-center my-6">
              {step === 0 ? (
                <Link to="/">Back to overview</Link>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    go(step - 1);
                  }}
                >
                  ← Back
                </button>
              )}
              <button className="action" disabled={busy} type="submit">
                {busy
                  ? "Submitting…"
                  : step === 3
                    ? error
                      ? "Retry submission"
                      : "Submit application"
                    : editing
                      ? "Save and return to review"
                      : "Continue →"}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
