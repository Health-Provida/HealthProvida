import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { usePortal } from "@/lib/workspace";
import { invoke } from "@/lib/access";
import { money } from "@/lib/format";
import { shortDate } from "@/lib/api";
import { toast } from "sonner";
type Summary = {
  promotions: {
    id: string;
    district: string;
    category: string;
    starts: string;
    ends: string;
    holds: number;
    bookings: number;
  }[];
  outcomes?: {
    bookings: number;
    attended: number;
    recorded: number;
    completed: number;
    rating: string | null;
    reviews: number;
  }[];
  funnel: { event: string; source: string; total: number }[];
  finance: { net: number }[];
  feedback: {
    appointment_id: string;
    ratings: Record<string, number>;
    review: string;
    reply: string;
    reported: string;
  }[];
  bank: { verified_name: string; available_at: string }[];
  letters: { plan: string; price: number; signed_at: string }[];
  margins: { name: string; agreement: string; margin_kobo: number }[];
};
export function OwnerTools({
  view,
  needsResponse = false,
  hasOtherReviews = false,
}: {
  view: "finance" | "growth" | "reviews" | "poster";
  needsResponse?: boolean;
  hasOtherReviews?: boolean;
}) {
  const { center, run, busy } = usePortal();
  const [days, period] = useState(7);
  const [account, verify] = useState("");
  const id = center.clinic_id;
  const request = <T,>(action: string, params = {}) =>
    invoke<T>("imaging-tools", { action, center: id, ...params });
  const summary = useQuery({
    queryKey: ["imaging-summary", id, days],
    queryFn: () => request<Summary>("summary", { days }),
    enabled: view !== "poster",
  });
  const url = window.location.origin + "/imaging?center=" + id + "&source=";
  const data = summary.data;
  const outcome = data?.outcomes?.[0];
  const feedback = data?.feedback?.filter((r) => !needsResponse || !r.reply) ?? [];
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied");
    } catch {
      toast.error("Select the text to copy it.");
    }
  };
  if (view === "poster")
    return (
      <section className="card card-pad mt-4 poster">
        <h2>{center.clinics.practitioner_name}</h2>
        <p>Scan to book an imaging service</p>
        <QRCodeSVG value={url + "qr"} size={220} marginSize={4} fgColor="#064E3B" />
        <p>healthprovida</p>
        <button className="btn btn-secondary" onClick={() => window.print()}>
          Print QR poster
        </button>
      </section>
    );
  if (summary.isError || (data && !Array.isArray(data.bank)))
    return (
      <button className="btn btn-secondary" onClick={() => summary.refetch()}>
        Unable to load owner details. Retry
      </button>
    );
  if (!data) return <p>Loading…</p>;
  if (view === "reviews")
    return (
      <>
        {!feedback.length && !hasOtherReviews && (
          <div className="card empty-state">No reviews in this view.</div>
        )}
        {feedback.map((r) => (
          <article className="card card-pad grid gap-3 mb-4" key={r.appointment_id}>
            <h2>Verified visit · {r.ratings.Overall}/5</h2>
            <div className="flex gap-3 flex-wrap">
              {Object.entries(r.ratings).map(([key, n]) => (
                <span key={key}>
                  {key} · {n}
                </span>
              ))}
            </div>
            <p>{r.review}</p>
            {(["reply", "report"] as const).map((action) =>
              r[action === "reply" ? "reply" : "reported"] ? (
                <p key={action}>{action === "reply" ? r.reply : "Reported for moderation"}</p>
              ) : (
                <form
                  key={action}
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const message = new FormData(e.currentTarget).get("message");
                    void run(
                      () => request(action, { booking: r.appointment_id, message }),
                      "Submitted",
                    );
                  }}
                >
                  <input
                    className="field"
                    name="message"
                    required
                    placeholder={
                      action === "reply"
                        ? "Public response without patient details"
                        : "Reason for moderation"
                    }
                  />
                  <button disabled={busy} className="btn btn-secondary">
                    {action === "reply" ? "Reply once" : "Report review"}
                  </button>
                </form>
              ),
            )}
          </article>
        ))}
      </>
    );
  if (view === "growth") {
    const button = '<a href="' + url.replace("&", "&amp;") + 'button">Book a scan</a>';
    return (
      <div className="dashboard-grid my-5">
        <section className="card card-pad grid gap-3">
          <h2>Booking Links</h2>
          <QRCodeSVG value={url + "qr"} size={136} marginSize={4} fgColor="#064E3B" />
          {[
            [url + "link", "Copy booking URL"],
            [button, "Copy HTML button"],
          ].map(([value, label]) => (
            <div key={label}>
              <input
                className="field w-full"
                value={value}
                readOnly
                aria-label={label}
                onFocus={(e) => e.target.select()}
              />
              <button className="text-link" onClick={() => copy(value)}>
                {label}
              </button>
            </div>
          ))}
          <h2>Promotions</h2>
          {!data.promotions.length && <p>No scheduled promotions.</p>}
          {data.promotions.map((p) => (
            <p key={p.id}>
              {p.district} · {p.category} · {p.starts} – {p.ends}
              <span className="block font-semibold text-[#064e3b]">
                {p.holds ?? 0} holds · {p.bookings ?? 0} paid bookings
              </span>
            </p>
          ))}
        </section>
        <section className="card card-pad">
          <h2>Scan Activity</h2>
          <select
            className="field my-3"
            aria-label="Period"
            value={days}
            onChange={(e) => period(Number(e.target.value))}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
          <div className="period-metrics">
            <div>
              <span>Net revenue</span>
              <strong>{money(Number(data.finance[0]?.net ?? 0))}</strong>
            </div>
            <div>
              <span>Attendance</span>
              <strong>
                {outcome?.recorded
                  ? Math.round((100 * outcome.attended) / outcome.recorded) + "%"
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Completed scans</span>
              <strong>{outcome?.completed ?? 0}</strong>
            </div>
            <div>
              <span>Rating · {outcome?.reviews ?? 0} reviews</span>
              <strong>{outcome?.rating ? outcome.rating + "/5" : "—"}</strong>
            </div>
          </div>
          <h3 className="mt-4 font-semibold">Activity by booking source</h3>
          {!data.funnel.length && (
            <p className="mt-2 text-muted-foreground">No activity in this period.</p>
          )}
          {data.funnel.map((s) => (
            <p className="task-row" key={s.event + s.source}>
              <span className="capitalize">
                {s.event.replaceAll("_", " ").replace("/", " · ")} {s.source}
              </span>{" "}
              <strong>{s.total}</strong>
            </p>
          ))}
        </section>
      </div>
    );
  }
  return (
    <div className="dashboard-grid mt-4">
      <section className="card card-pad grid gap-3">
        <h2>Payout Account</h2>
        {data.bank.map((b) => (
          <p key={b.available_at}>
            {b.verified_name} · Available{" "}
            {new Date(b.available_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })} WAT
          </p>
        ))}
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              fields = Object.fromEntries(new FormData(form));
            void run(async () => {
              if (!account) {
                const result = await request<{ name: string }>("bank", fields);
                verify(result.name);
                form.querySelector<HTMLInputElement>("[name=password]")!.value = "";
              } else {
                await request("confirm", fields);
                verify("");
                form.reset();
                toast.success("Account verified. A 24-hour hold applies.");
              }
            });
          }}
        >
          <label className="form-field">
            Bank code
            <input
              className="field"
              required
              readOnly={!!account}
              name="bank"
              inputMode="numeric"
              pattern="[0-9]{3,6}"
            />
          </label>
          <label className="form-field">
            Account number
            <input
              className="field"
              required
              readOnly={!!account}
              name="number"
              inputMode="numeric"
              pattern="[0-9]{10}"
            />
          </label>
          <label className="form-field" hidden={!!account}>
            Current password
            <input
              className="field"
              disabled={!!account}
              required
              type="password"
              autoComplete="current-password"
              name="password"
            />
          </label>
          {account && (
            <>
              <p>Confirm {account}. A 24-hour hold applies.</p>
              <label className="form-field">
                Email code
                <input
                  className="field"
                  name="code"
                  required
                  pattern="[0-9]{6}"
                  autoComplete="one-time-code"
                />
              </label>
              <button type="button" onClick={() => verify("")}>
                Change account
              </button>
            </>
          )}
          <button className="btn btn-primary" disabled={busy}>
            {account ? "Confirm bank change" : "Verify account"}
          </button>
        </form>
      </section>
      <section className="card card-pad grid gap-3 content-start">
        <h2>Letters of Intent</h2>
        <p>Signing records your interest. No charge is made.</p>
        {["Pro", "Facility"].map((plan) => {
          const price = center.offers?.[plan],
            letter = data.letters.find((l) => l.plan === plan);
          return (
            <div className="task-row" key={plan}>
              {plan} ·{" "}
              {letter ? (
                money(letter.price) + " signed " + shortDate(letter.signed_at)
              ) : price == null ? (
                "No offer available"
              ) : (
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => run(() => request("letter", { plan, price }), "Letter signed")}
                >
                  Sign for {money(price)}
                </button>
              )}
            </div>
          );
        })}
        {data.margins.map((m) => (
          <p key={m.name + m.agreement}>
            {m.name} · {m.agreement} margin {money(m.margin_kobo / 100)}
          </p>
        ))}
      </section>
    </div>
  );
}
