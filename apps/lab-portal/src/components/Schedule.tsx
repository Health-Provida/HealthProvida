import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useManagement, fields } from "@/lib/management";
import { wat } from "@/lib/lab-workflow";
import { Button } from "@/components/ui/button";
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const local = (raw: string) => new Date(Date.parse(raw) + 3600000).toISOString().slice(0, 16);
export function Schedule() {
  const { branches } = useAuth();
  const { data, error, save } = useManagement();
  const [site, setSite] = useState(branches[0]?.id);
  const [method, setMethod] = useState("walkin");
  const cal = data?.calendar?.find((c) => c.branch === site && c.method === method);
  const hours = cal?.hours ?? branches.find((b) => b.id === site)?.hours ?? {};
  const [extra, setExtra] = useState(0);
  if (error) return <p role="alert">{error.message}</p>;
  if (!data) return <p>Loading availability…</p>;
  return (
    <section className="lab-box space-y-4 mb-6">
      <h2>Branch availability</h2>
      {new URLSearchParams(location.search).get("confirm") === "1" && (
        <p>Review the selected branch and method, then confirm if your schedule is unchanged.</p>
      )}
      <div className="lab-form">
        <label>
          Branch
          <select value={site} onChange={(e) => setSite(Number(e.target.value))}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Collection method
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="walkin">Walk-in</option>
            <option value="home">Home collection</option>
          </select>
        </label>
        {cal && (
          <Button variant="outline" onClick={() => void save("confirm", { branch: site, method })}>
            Confirm no changes
          </Button>
        )}
      </div>
      {cal && <p>Last confirmed {wat(cal.confirmed_at)}</p>}
      <form
        key={site + method + cal?.confirmed_at}
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = fields(e.currentTarget);
          const selected = Object.fromEntries(
            days.flatMap((d, i) =>
              f[d] ? [[i + 1, { open: f[d + "open"], close: f[d + "close"] }]] : [],
            ),
          );
          const blackouts = Object.keys(f)
            .filter((k) => k.startsWith("start") && f[k])
            .map((k) => ({
              start: f[k] + ":00+01:00",
              end: f[k.replace("start", "end")] + ":00+01:00",
            }));
          if (
            await save("schedule", {
              branch: site,
              method,
              mode: f.mode,
              paused: !!f.paused,
              hours: selected,
              capacity: f.capacity,
              notice: f.notice,
              buffer: f.buffer,
              fee: f.fee ?? 0,
              areas:
                f.areas
                  ?.split(",")
                  .map((s) => s.trim())
                  .filter(Boolean) ?? [],
              blackouts,
            })
          )
            setExtra(0);
        }}
      >
        <div className="lab-form">
          <label>
            Booking path
            <select name="mode" defaultValue={cal?.mode ?? "request"}>
              <option value="request">Request to book</option>
              <option value="instant">Instant booking</option>
            </select>
          </label>
          <label>
            {method === "home" ? "Collectors per two-hour window" : "Arrival capacity"}
            <input
              type="number"
              min={1}
              required
              name="capacity"
              defaultValue={cal?.capacity ?? 1}
            />
          </label>
          <label>
            Notice in minutes
            <input name="notice" type="number" min={0} required defaultValue={cal?.notice ?? 60} />
          </label>
          <label>
            Buffer in minutes
            <input name="buffer" type="number" min={0} required defaultValue={cal?.buffer ?? 15} />
          </label>
          {method === "home" && (
            <>
              <label>
                Districts, separated by commas
                <input name="areas" required defaultValue={cal?.areas.join(", ")} />
              </label>
              <label>
                Collection fee (₦)
                <input
                  required
                  min={0}
                  step=".01"
                  type="number"
                  name="fee"
                  defaultValue={cal?.fee ?? 0}
                />
              </label>
            </>
          )}
        </div>
        <h3>Weekly hours · Africa/Lagos</h3>
        {days.map((d, i) => {
          const h = hours[i + 1];
          return (
            <div key={d} className="flex flex-wrap items-center gap-3 text-sm">
              <label className="w-28">
                <input name={d} type="checkbox" defaultChecked={!!h} /> {d}
              </label>
              {["open", "close"].map((k) => (
                <input
                  key={k}
                  className="border rounded-lg p-2"
                  type="time"
                  required
                  aria-label={d + " " + k}
                  name={d + k}
                  defaultValue={
                    h?.[k as "open" | "close"]?.slice(0, 5) ?? (k === "open" ? "09:00" : "17:00")
                  }
                />
              ))}
            </div>
          );
        })}
        <h3>Blackout periods</h3>
        <p>
          Clear both times to remove a period. Conflicting orders must be resolved before closing a
          window.
        </p>
        {Array.from({ length: (cal?.blackouts.length ?? 0) + extra }, (_, i) => {
          const parts = cal?.blackouts[i]?.slice(1, -1).replaceAll('"', "").split(",");
          return (
            <div className="lab-form" key={i}>
              {["start", "end"].map((k, j) => (
                <label key={k}>
                  Blackout {k}
                  <input
                    type="datetime-local"
                    name={k + i}
                    defaultValue={parts ? local(parts[j]) : ""}
                  />
                </label>
              ))}
            </div>
          );
        })}
        <Button variant="outline" type="button" onClick={() => setExtra(extra + 1)}>
          Add blackout
        </Button>
        <label className="block">
          <input type="checkbox" name="paused" defaultChecked={cal?.paused} /> Pause bookings and
          keep the listing visible
        </label>
        <Button disabled={!site}>Save schedule</Button>
      </form>
    </section>
  );
}
