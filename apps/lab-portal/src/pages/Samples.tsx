import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Specimen } from "@/components/Collection";
import { PageHeader } from "@/components/ui-kit";
import { useLab } from "@/lib/lab-store";
import { sampleStatusLabel } from "@/lib/lab-data";
export default function Samples() {
  const { orders, samples } = useLab();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const rows = samples.filter(
    (s) =>
      (!status || status === s.status) &&
      [s.reference, s.specimen, s.patientName, s.test]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <AppShell>
      <PageHeader title="Samples" subtitle="Track each specimen from collection to completion." />
      <div className="lab-form mb-6">
        <label>
          Search samples
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All samples</option>
            {Object.entries(sampleStatusLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="space-y-3">
        {rows.length === 0 && <p>No samples match this view.</p>}
        {rows.map((s) => {
          const o = orders.find((x) => x.id === s.orderId);
          return o && <Specimen key={s.id} sample={s} order={o} />;
        })}
      </div>
    </AppShell>
  );
}
