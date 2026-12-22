import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
type Application = {
  id: number;
  revision: number;
  stage: string;
  lab_id?: number;
  lab_name: string;
  registration_number: string;
  contact_person_name: string;
  email: string;
  phone: string;
  lab_type: string;
  website: string;
  branches: {
    name: string;
    address: string;
    city: string;
    state: string;
    phone?: string;
    operating_hours: { day: string; isOpen: boolean; openTime: string; closeTime: string }[];
  }[];
  home_collection: boolean;
  turnaround_time_hours: number;
  test_catalog: {
    selected_categories: string[];
    selected_tests: string[];
    custom_tests: { name: string; category: string; price: string }[];
  };
  evidence: Record<string, string>;
  agreements: Record<string, string>;
  history?: { decision: string; actor: string; reason: string; stamp: string }[];
};
type Queue = {
  config: { checklist: string[]; agreements: Record<string, string> };
  items: Application[] | null;
};
type Admin = {
  labs: { id: number; name: string }[];
  master: { id: number; name: string }[];
  offers: {
    name: string;
    test: number;
    lab: number;
    branch: number;
    method: string;
    master?: number;
    agreement?: string;
    margin: number;
  }[];
  tasks: { visit: string; kind: string }[];
  failures: { key: string; attempts: number; kind: string }[];
  refunds: { reference: string; amount_kobo: number }[];
  settlements: { visit: string; order: string; amount: number; expected: string }[];
};
async function call<T>(action: string, payload: Record<string, unknown> = {}) {
  const { data, error } = await supabase!.rpc(
    ["review", "invite", "queue", "configure"].includes(action) ? "lab_application" : "lab_admin",
    { action, payload },
  );
  if (error) throw Error(error.message);
  return data as T;
}
async function inspect(id: string) {
  const { data, error } = await supabase!.functions.invoke("lab-report", {
    body: { action: "evidence", id },
  });
  if (error || !(data instanceof Blob)) {
    toast.error("Unable to retrieve this document");
    return;
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.download = "evidence";
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const getFields = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<string, string>;
export default function LabApplications() {
  const { role } = useAuth();
  const cache = useQueryClient();
  const applications = useQuery({
    queryKey: ["lab-applications"],
    enabled: role === "super_admin",
    queryFn: () => call<Queue>("queue"),
    gcTime: 0,
  });
  const admin = useQuery({
    queryKey: ["lab-admin"],
    enabled: role === "super_admin",
    queryFn: () => call<Admin>("summary"),
    gcTime: 0,
  });
  const change = useMutation({
    mutationFn: ({ action, payload }: { action: string; payload: Record<string, unknown> }) =>
      call(action, payload),
    onSuccess: async () => {
      toast.success("Update recorded");
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["lab-applications"] }),
        cache.invalidateQueries({ queryKey: ["lab-admin"] }),
      ]);
    },
    onError: (e) => toast.error(e.message),
  });
  if (role !== "super_admin") return null;
  const aData = admin.data,
    config = applications.data?.config;
  const send = (action: string, payload: Record<string, unknown>) =>
    change.mutate({ action, payload });
  const form = (
    action: string,
    body: React.ReactNode,
    base: Record<string, unknown> = {},
    label = "Save",
  ) => (
    <form
      className="my-3 flex flex-wrap gap-2 items-center"
      onSubmit={(e) => {
        e.preventDefault();
        send(action, { ...base, ...getFields(e.currentTarget) });
      }}
    >
      {body}
      <Button disabled={change.isPending}>{label}</Button>
    </form>
  );
  const input = (name: string, label: string, type = "text", required = true) => (
    <label key={name} className="grid gap-1 text-sm">
      {label}
      <input
        className="border rounded p-2"
        type={type}
        name={name}
        step={type === "number" ? ".01" : undefined}
        required={required}
      />
    </label>
  );
  return (
    <section className="mb-6 rounded-lg border p-4 space-y-3 [&_summary]:cursor-pointer [&_select]:border [&_select]:p-2 [&_input]:border [&_input]:p-2">
      <h2 className="font-semibold">Laboratory applications</h2>
      {applications.isLoading && <p>Loading applications…</p>}
      {(applications.error || admin.error) && (
        <p role="alert">Unable to load laboratory management.</p>
      )}
      <details>
        <summary>Create an officer draft</summary>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            send("invite", { form: getFields(e.currentTarget) });
          }}
        >
          {input("lab_name", "Laboratory name")}
          {input("email", "Owner email", "email")}
          <Button>Invite owner to claim</Button>
        </form>
      </details>
      {config && (
        <details>
          <summary>Application checklist and agreement versions</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const { checklist, ...agreements } = getFields(e.currentTarget);
              send("configure", {
                agreements,
                checklist: checklist
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
              });
            }}
          >
            <label>
              Required documents, one per line
              <textarea
                className="block w-full border p-2"
                name="checklist"
                rows={5}
                defaultValue={config.checklist.join("\n")}
              />
            </label>
            {Object.entries(config.agreements).map(([k, v]) => (
              <label className="block" key={k}>
                {k} <input required name={k} defaultValue={v} />
              </label>
            ))}
            <Button>Save checklist</Button>
          </form>
        </details>
      )}
      {applications.data?.items?.map((a) => (
        <details key={a.id} className="border-t py-3">
          <summary>
            {a.lab_name} · {a.registration_number} · {a.stage}
          </summary>
          <p>
            {a.contact_person_name} · {a.email} · {a.phone}
          </p>
          <p>{[a.lab_type, a.website].filter(Boolean).join(" · ")}</p>
          <h3 className="mt-3 font-medium">Branches and operating hours</h3>
          {a.branches.map(
            (
              b: {
                name: string;
                address: string;
                city: string;
                state: string;
                phone?: string;
                operating_hours: {
                  day: string;
                  isOpen: boolean;
                  openTime: string;
                  closeTime: string;
                }[];
              },
              i: number,
            ) => (
              <div key={i} className="mb-2">
                <p>
                  {b.name} · {[b.address, b.city, b.state, b.phone].filter(Boolean).join(", ")}
                </p>
                <p>
                  {b.operating_hours
                    .map(
                      (h) => h.day + " " + (h.isOpen ? h.openTime + "–" + h.closeTime : "closed"),
                    )
                    .join(", ")}
                </p>
              </div>
            ),
          )}
          <h3 className="font-medium">Test catalogue</h3>
          <p>
            Home collection {a.home_collection ? "available" : "unavailable"}
            {a.turnaround_time_hours && ` · Within ${a.turnaround_time_hours} hours`}
          </p>
          <p>
            {[...a.test_catalog.selected_categories, ...a.test_catalog.selected_tests].join(", ")}
          </p>
          {a.test_catalog.custom_tests.map(
            (t: { name: string; category: string; price: string }, i: number) => (
              <p key={i}>
                {t.name} · {t.category} · ₦{t.price}
              </p>
            ),
          )}

          <div className="flex flex-wrap gap-2">
            {Object.entries(a.evidence ?? {}).map(([label, id]) => (
              <Button variant="outline" key={label} onClick={() => void inspect(id)}>
                Review {label}
              </Button>
            ))}
          </div>
          <p>
            {Object.entries(a.agreements ?? {})
              .map(([k, v]) => k + " v" + v)
              .join(" · ")}
          </p>
          {a.history?.map((h, i) => (
            <p key={i}>
              {h.decision} · {h.reason} · {h.actor} · {new Date(h.stamp).toLocaleString()}
            </p>
          ))}
          {form(
            "review",
            <>
              <select required name="stage" aria-label="Review decision" defaultValue="">
                <option disabled value="">
                  Choose a decision
                </option>
                {["Submitted", "Site visit scheduled", "Awaiting approval"].includes(a.stage) && (
                  <>
                    <option>More information needed</option>
                    <option>Site visit scheduled</option>
                    {a.stage === "Awaiting approval" ? (
                      <option>Verified</option>
                    ) : (
                      <option>Awaiting approval</option>
                    )}
                    <option>Rejected</option>
                  </>
                )}
                {a.lab_id && (
                  <>
                    <option>Suspended</option>
                    <option>Delisted</option>
                  </>
                )}
              </select>
              {input("reason", "Reason or visit details", "text", false)}
            </>,
            { id: a.id, expected: a.stage, revision: a.revision },
            "Record decision",
          )}
        </details>
      ))}
      {aData && (
        <>
          <details>
            <summary>Test mapping and margin agreements</summary>
            {form(
              "master",
              <>
                {input("name", "Master name")}
                {input("category", "Category")}
                {input("sample", "Sample type")}
                {input("synonyms", "Synonyms", "text", false)}
                {input("preparation", "Approved preparation")}
              </>,
              {},
              "Save master",
            )}
            {aData.offers?.map((o) => (
              <div key={[o.branch, o.method, o.test].join("/")}>
                <strong>
                  {o.name} · Branch {o.branch} · {o.method} · {o.master ? "Mapped" : "Unresolved"}
                </strong>
                {form(
                  "map",
                  <>
                    <select
                      aria-label="Master test"
                      name="master"
                      required
                      defaultValue={o.master ?? ""}
                    >
                      <option value="">Select test</option>
                      {aData.master.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <label>
                      Agreement <input name="agreement" defaultValue={o.agreement ?? ""} />
                    </label>
                    <label>
                      Margin (₦){" "}
                      <input
                        required
                        type="number"
                        min="0"
                        step=".01"
                        name="margin"
                        defaultValue={o.margin}
                      />
                    </label>
                  </>,
                  { test: o.test, branch: o.branch, method: o.method },
                )}
              </div>
            ))}
          </details>
          <details>
            <summary>Laboratory promotions</summary>
            {form(
              "promote",
              <>
                <select name="org" aria-label="Laboratory" required>
                  {aData.labs?.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
                {input("starts", "Start", "date")}
                {input("ends", "End", "date")}
                {input("price", "Price (₦)", "number")}
              </>,
              {},
              "Schedule promotion",
            )}
          </details>
          <details>
            <summary>Laboratory support and settlements</summary>
            {aData.tasks?.map((t) => (
              <p key={t.visit}>
                {t.kind} · {t.visit}{" "}
                <Button onClick={() => send("follow-up", { visit: t.visit })}>Alert branch</Button>
              </p>
            ))}
            {aData.failures?.map((j) => (
              <p key={j.key}>
                {j.kind} · {j.attempts} attempts{" "}
                <Button onClick={() => send("retry", { key: j.key })}>Retry email</Button>
              </p>
            ))}
            {aData.refunds?.map((r) => (
              <p key={r.reference}>
                {r.reference} · ₦{r.amount_kobo / 100}{" "}
                <Button onClick={() => send("refunded", { reference: r.reference })}>
                  Confirm gateway refund
                </Button>
              </p>
            ))}
            {aData.settlements?.map((s) => (
              <div key={s.visit}>
                {s.order} · Due ₦{s.amount}
                {form(
                  "settle",
                  <>
                    <label>
                      Expected payout{" "}
                      <input required name="expected" defaultValue={s.expected} type="date" />
                    </label>
                    {input("paid", "Settled (₦)", "number", false)}
                    {input("reference", "Gateway reference")}
                  </>,
                  { visit: s.visit },
                  "Reconcile",
                )}
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
