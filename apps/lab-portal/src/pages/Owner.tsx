import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { useManagement, fields, type Finance } from "@/lib/management";
import { edge, download, wat, message } from "@/lib/lab-workflow";
import { formatNaira } from "@/lib/lab-data";
function exportRows(rows: Finance[]) {
  const csv = [
    [
      "Order",
      "Amount",
      "Collection (included)",
      "Margin (included)",
      "Due",
      "Payment",
      "Expected",
      "Paid",
      "Gateway reference",
      "Attendance",
    ],
    ...rows.map((r) => [
      r.reference,
      r.total,
      r.fee,
      r.margin,
      r.total - r.margin,
      r.payment,
      r.expected,
      r.paid,
      r.gateway,
      r.attendance,
    ]),
  ]
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v ?? "")
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  download(new Blob([csv], { type: "text/csv" }), "lab-payouts.csv");
}
const metrics = [
  "Overall",
  "Wait time",
  "Communication",
  "Cleanliness",
  "Price accuracy",
  "Staff friendliness",
  "Quality of care",
];
export default function Owner({ page }: { page: "Payouts" | "Reviews" | "Growth" }) {
  const { labId, currentLab } = useAuth();
  const { data, error, save, reload } = useManagement();
  const [source, setSource] = useState("poster");
  const [sent, setSent] = useState(false);
  const url = new URL("/laboratories", location.origin);
  url.searchParams.set("lab", labId!);
  url.searchParams.set("source", source || "poster");
  const rows = data?.finance ?? [];
  const feedback = data?.reviews ?? [];
  return (
    <AppShell>
      <PageHeader title={page} subtitle={currentLab?.name} />
      {!data ? (
        <p>{error?.message || "Loading…"}</p>
      ) : (
        <div className="space-y-6">
          {page === "Payouts" && (
            <>
              <div className="lab-box">
                <div className="flex flex-wrap gap-4 justify-between">
                  <h2>Order settlements</h2>
                  <Button variant="outline" onClick={() => exportRows(rows)}>
                    Export CSV
                  </Button>
                </div>
                <p>
                  Collection is included once. The agreed margin is deducted from the patient total.
                </p>
                <div className="overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        {[
                          "Order",
                          "Total",
                          "Collection",
                          "Margin",
                          "Due",
                          "Payment",
                          "Expected payout",
                          "Settled",
                          "Attendance",
                        ].map((x) => (
                          <th className="p-3" key={x}>
                            {x}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr className="border-t" key={r.reference}>
                          <td>
                            <code>{r.reference}</code>
                          </td>
                          {[r.total, r.fee, r.margin, r.total - r.margin].map((n, i) => (
                            <td key={i}>{formatNaira(n)}</td>
                          ))}
                          <td>{r.payment}</td>
                          <td>{r.expected || "Pending"}</td>
                          <td>
                            {r.paid == null
                              ? "—"
                              : formatNaira(r.paid) +
                                (r.paid !== r.total - r.margin ? " · Check amount" : "")}{" "}
                            {r.gateway}
                          </td>
                          <td>{r.attendance ? wat(r.attendance) : "Pending"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!rows.length && <p>No funded orders yet.</p>}
              </div>
              <section className="lab-box">
                <h2>Bank details</h2>
                <p>
                  {data.bank
                    ? data.bank.bank +
                      " ••••" +
                      data.bank.last +
                      " · Effective " +
                      wat(data.bank.available)
                    : "Changes require your password, a fresh email code and a 24-hour hold."}
                </p>
                <form
                  className="lab-form mt-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    try {
                      const response = await edge<{ sent: boolean }>("lab-access", {
                        action: "bank",
                        org: labId,
                        ...fields(form),
                      });
                      setSent(response.sent);
                      if (!response.sent) {
                        form.reset();
                        await reload();
                        toast.success("Bank change recorded. Payouts are held for 24 hours.");
                      }
                    } catch (e) {
                      toast.error(message(e));
                    }
                  }}
                >
                  <label>
                    Bank
                    <input required name="bank" />
                  </label>
                  <label>
                    Account number
                    <input name="account" required inputMode="numeric" pattern="[0-9]{10}" />
                  </label>
                  <label>
                    Current password
                    <input
                      type="password"
                      name="currentPassword"
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  {sent && (
                    <label>
                      Email code
                      <input required name="code" pattern="[0-9]{6}" inputMode="numeric" />
                    </label>
                  )}
                  <Button>{sent ? "Confirm bank change" : "Send verification code"}</Button>
                </form>
              </section>
            </>
          )}
          {page === "Reviews" && (
            <>
              <div className="lab-box grid gap-4 sm:grid-cols-3">
                {metrics.map((m) => {
                  const values = feedback
                    .map((r) => Number(r.ratings[m]))
                    .filter((n) => n >= 1 && n <= 5);
                  return (
                    <div key={m}>
                      <p>{m}</p>
                      <strong>
                        {values.length
                          ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) + " / 5"
                          : "Unrated"}
                      </strong>
                    </div>
                  );
                })}
              </div>
              {feedback.map((r) => (
                <article key={r.visit} className="lab-box">
                  <p>
                    {r.ratings.Overall} / 5 · {r.comment}
                  </p>
                  {r.reply && <p>Your reply · {r.reply}</p>}
                  {r.reported ? (
                    <p>Sent for moderation</p>
                  ) : (
                    <form
                      className="lab-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void save(
                          ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value,
                          { ...fields(e.currentTarget), visit: r.visit },
                        );
                      }}
                    >
                      <label>
                        Message
                        <input required name="text" maxLength={2000} />
                      </label>
                      {!r.reply && <Button value="reply">Publish one reply</Button>}
                      <Button variant="outline" value="report">
                        Report for moderation
                      </Button>
                    </form>
                  )}
                </article>
              ))}
            </>
          )}
          {page === "Growth" && (
            <>
              <div className="grid gap-6 sm:grid-cols-2">
                {[7, 30].map((days) => {
                  const orders = rows.filter(
                    (r) => Date.parse(r.date) >= Date.now() - days * 86400000,
                  );
                  return (
                    <section key={days} className="lab-box">
                      <h2>Last {days} days</h2>
                      <p>
                        {orders.length} funded orders ·{" "}
                        {orders.filter((r) => r.status === "completed").length} completed
                      </p>
                    </section>
                  );
                })}
              </div>
              <section className="lab-box grid gap-6 sm:grid-cols-[auto_1fr]">
                <div id="poster" className="space-y-3">
                  <h2>{currentLab?.name}</h2>
                  <p>Scan to book a test</p>
                  <QRCodeSVG size={176} value={url.href} marginSize={4} />
                </div>
                <div className="space-y-3 min-w-0 lab-fields">
                  <label>
                    Booking source
                    <input
                      value={source}
                      maxLength={60}
                      onChange={(e) => setSource(e.target.value)}
                    />
                  </label>
                  <label>
                    Booking link
                    <input readOnly value={url.href} onFocus={(e) => e.target.select()} />
                  </label>
                  <label>
                    HTML booking button
                    <textarea
                      readOnly
                      onFocus={(e) => e.target.select()}
                      value={
                        '<a href="' +
                        url.href.replaceAll("&", "&amp;") +
                        '" style="background:#006D3C;color:white;padding:12px 16px;border-radius:12px">Book a test</a>'
                      }
                    />
                  </label>
                  <Button onClick={() => window.print()}>Print booking poster</Button>
                </div>
              </section>
              <section className="lab-box">
                <h2>Promoted placements</h2>
                {data.promotions?.map((p) => (
                  <p key={p.id}>
                    {p.starts} – {p.ends} · {formatNaira(p.price)} · {p.impressions} impressions ·{" "}
                    {p.clicks} clicks
                  </p>
                )) ?? <p>No scheduled promotions.</p>}
              </section>
              <section className="lab-box">
                <h2>Letter of intent</h2>
                <p>Record your interest at the offered price. No payment is taken.</p>
                {data.letters?.map((l) => (
                  <p key={l.plan}>
                    {l.plan} · {formatNaira(l.price)} · Signed {wat(l.signed_at)}
                  </p>
                ))}
                <form
                  className="lab-form mt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save("letter", fields(e.currentTarget));
                  }}
                >
                  <label>
                    Plan
                    <select name="plan">
                      <option>Pro</option>
                      <option>Facility</option>
                    </select>
                  </label>
                  <label>
                    Offered price (₦)
                    <input required name="price" type="number" min="0.01" step=".01" />
                  </label>
                  <Button>Sign letter of intent</Button>
                </form>
              </section>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
