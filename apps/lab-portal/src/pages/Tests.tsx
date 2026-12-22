import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useLab } from "@/lib/lab-store";
import { useManagement, fields } from "@/lib/management";
import { formatNaira } from "@/lib/lab-data";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
export default function Tests() {
  const { data, save, error } = useManagement();
  const { tests } = useLab();
  const { branches } = useAuth();
  const [selection, select] = useState(0);
  const [masterId, setMasterId] = useState("");
  const [id, setId] = useState("");
  const calendar = data?.calendar?.[selection];
  const test = tests.find((t) => t.id === id);
  const master = data?.master.find((m) => String(m.id) === masterId);
  const offers =
    data?.offers?.filter((o) => o.branch === calendar?.branch && o.method === calendar?.method) ??
    [];
  const price = offers.find((o) => String(o.test) === id);
  return (
    <AppShell>
      <PageHeader
        title="Tests and pricing"
        subtitle="Set branch prices in naira. A test needs a master match to appear in search."
      />
      {error && <p role="alert">{error.message}</p>}
      {!calendar ? (
        <Link className="text-primary underline" to="/settings">
          Set branch hours and collection methods first
        </Link>
      ) : (
        <>
          <div className="lab-form mb-6">
            <label>
              Collection schedule
              <select value={selection} onChange={(e) => select(Number(e.target.value))}>
                {data?.calendar?.map((c, i) => (
                  <option key={i} value={i}>
                    {branches.find((b) => b.id === c.branch)?.name} ·{" "}
                    {c.method === "home" ? "Home collection" : "Walk-in"} · {c.mode}
                  </option>
                ))}
              </select>
            </label>
            <Button
              onClick={() => {
                setId("");
                setMasterId("");
              }}
            >
              Add a test
            </Button>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              {tests.map((t) => {
                const o = offers.find((x) => String(x.test) === t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setId(t.id);
                      setMasterId(t.masterId ? String(t.masterId) : "");
                    }}
                    className={
                      "lab-box text-left w-full " + (id === t.id ? "ring-2 ring-primary" : "")
                    }
                  >
                    <strong>{t.name}</strong>
                    <p>
                      {!t.masterId ? "Awaiting mapping review" : o?.active ? "Listed" : "Unlisted"}{" "}
                      · {o ? formatNaira(o.price + o.margin) : "No price here"}
                    </p>
                    {o && Date.parse(o.priced_at) < Date.now() - 90 * 86400000 && (
                      <small>Review price · over 90 days old</small>
                    )}
                  </button>
                );
              })}
            </div>
            <form
              className="lab-box lab-form"
              key={selection + "-" + id + "-" + price?.priced_at}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = fields(e.currentTarget);
                if (
                  await save("price", {
                    ...f,
                    active: !!f.active,
                    test: id || null,
                    branch: calendar.branch,
                    method: calendar.method,
                  })
                ) {
                  setId("");
                  setMasterId("");
                }
              }}
            >
              <h2 className="text-xl col-span-full">{test ? "Edit test" : "New test"}</h2>
              <label>
                Local name
                <input required name="name" defaultValue={test?.name} />
              </label>
              <label>
                Category
                <input required name="category" defaultValue={test?.category} />
              </label>
              <label className="col-span-full">
                Master test
                <select
                  name="master"
                  value={masterId}
                  onChange={(e) => setMasterId(e.target.value)}
                >
                  <option value="">Submit for review</option>
                  {data?.master.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · {m.synonyms.join(", ")} · {m.sample}
                    </option>
                  ))}
                </select>
              </label>
              {master && (
                <p className="col-span-full">
                  {master.category} · {master.sample} · {master.preparation}
                </p>
              )}
              <label>
                Lab price (₦)
                <input
                  required
                  name="price"
                  type="number"
                  min="0"
                  step=".01"
                  defaultValue={price?.price ?? test?.labPrice}
                />
              </label>
              <label>
                Pricing
                <select name="price_type" defaultValue={price?.price_type}>
                  {["fixed", "from", "on-request"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Intake minutes
                <input
                  required
                  type="number"
                  name="duration"
                  min={5}
                  max={480}
                  defaultValue={price?.duration ?? 30}
                />
              </label>
              <label>
                Turnaround hours
                <input
                  required
                  type="number"
                  name="turnaround"
                  min={1}
                  defaultValue={price?.turnaround ?? 24}
                />
              </label>
              <p className="col-span-full">
                Agreed margin · {formatNaira(price?.margin ?? 0)} {price?.agreement} · Collection
                fee {formatNaira(calendar.fee)}
              </p>
              <label>
                <input name="active" type="checkbox" defaultChecked={price?.active ?? true} /> Offer
                this test
              </label>
              <Button>Save test</Button>
            </form>
          </div>
        </>
      )}
    </AppShell>
  );
}
