import { BookingChanges, ReferralUpload } from "./ScanBookingTools";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { downloadReport, imagingAction, scanDate, time, type PatientScan } from "@/utils/imaging";

const dimensions = [
  "Overall",
  "Wait time",
  "Communication",
  "Cleanliness",
  "Price accuracy",
  "Staff friendliness",
  "Quality of care",
];
type Props = {
  scan: PatientScan;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  reportsOnly: boolean;
};
export default function ScanActions({ scan, busy, run, reportsOnly }: Props) {
  const [verify, setVerify] = useState(false);
  const [link, setLink] = useState("");
  const [shares, setShares] = useState<{ id: string; expires_at: string }[]>([]);
  const report = (action: string, values = {}) =>
    imagingAction("imaging-report", { action, order: scan.report_id, ...values });
  const visit = (action: string, values = {}) =>
    imagingAction("imaging-tools", { action, booking: scan.appointment_id, ...values });
  const code = scan.code!;
  const booked = ["Confirmed", "Rescheduled"].includes(scan.booking_status ?? "");
  const canReview =
    !scan.reviewed && (scan.booking_status === "Attended" || scan.order_status === "Completed");
  return (
    <fieldset
      disabled={busy}
      className="flex flex-wrap items-center gap-3 text-emerald-900 [&_button]:font-semibold [&_input]:border [&_input]:rounded-lg [&_input]:p-2"
    >
      {!reportsOnly && booked && code && (
        <>
          <details>
            <summary className="cursor-pointer">Appointment pass</summary>
            <QRCodeSVG
              id={"pass-" + code}
              value={"HP:" + scan.clinic_id + ":" + code}
              size={150}
              marginSize={4}
            />
            <button
              onClick={() => {
                const svg = document
                  .getElementById("pass-" + code)!
                  .cloneNode(true) as SVGSVGElement;
                const w = svg.viewBox.baseVal.width;
                svg.setAttribute("height", "205");
                svg.setAttribute("viewBox", "0 0 " + w + " " + (w + 10));
                const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
                txt.setAttribute("x", String(w / 2));
                txt.setAttribute("y", String(w + 4));
                txt.setAttribute("font-size", "2");
                txt.setAttribute("text-anchor", "middle");
                txt.textContent = code + " · " + time(scan.starts_at) + " WAT";
                const date = txt.cloneNode() as SVGTextElement;
                date.setAttribute("y", String(w + 7));
                date.textContent = scanDate(scan.starts_at);
                svg.append(date);
                svg.append(txt);
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }),
                );
                a.download = "pass-" + scanDate(scan.starts_at) + ".svg";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Save offline pass
            </button>
          </details>
          {scan.intent === "Coming" ? (
            <span>Attendance confirmed</span>
          ) : (
            <button onClick={() => run(() => visit("intent"))}>I plan to attend</button>
          )}
        </>
      )}
      {!reportsOnly &&
        booked &&
        ["New", "Placed", "Accepted"].includes(scan.order_status ?? "") && (
          <>
            <BookingChanges key={code} scan={scan} run={run} />
            <ReferralUpload scan={scan} run={run} />
          </>
        )}
      {canReview && !reportsOnly && (
        <details>
          <summary className="cursor-pointer">Review this visit</summary>
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void run(() =>
                visit("review", {
                  ratings: Object.fromEntries(dimensions.map((k) => [k, Number(d.get(k))])),
                  review: d.get("review"),
                }),
              );
            }}
          >
            {dimensions.map((k) => (
              <label key={k}>
                {k}{" "}
                <select required name={k}>
                  <option value="">Rate</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            ))}
            <textarea
              name="review"
              aria-label="Comments"
              placeholder="Keep medical details private"
              maxLength={1000}
            />
            <button>Submit review</button>
          </form>
        </details>
      )}
      {scan.report_id && (
        <>
          <button
            onClick={() =>
              run(async () => {
                await report("send");
                setVerify(true);
              })
            }
          >
            {verify ? "Resend email code" : "Download report"}
          </button>
          {verify && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const pin = String(new FormData(e.currentTarget).get("pin"));
                void run(async () => {
                  await downloadReport(scan.report_id!, code, pin);
                  setVerify(false);
                });
              }}
            >
              <label>
                Email code{" "}
                <input
                  required
                  pattern="[0-9]{6}"
                  name="pin"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </label>{" "}
              <button>Verify and download</button>
            </form>
          )}
          <details
            onToggle={(e) => {
              if (e.currentTarget.open) void run(async () => setShares(await report("shares")));
            }}
          >
            <summary className="cursor-pointer">Share with a booked provider</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const provider = new FormData(e.currentTarget).get("email");
                void run(async () => {
                  const grant = await report("share", { provider });
                  setShares(await report("shares"));
                  setLink(
                    location.origin + "/results?order=" + scan.report_id + "&share=" + grant.id,
                  );
                });
              }}
            >
              <label>
                Provider email <input type="email" required name="email" />
              </label>{" "}
              <button>Create 7-day link</button>
            </form>
            {link && (
              <input
                readOnly
                aria-label="Private link"
                value={link}
                onFocus={(e) => e.target.select()}
              />
            )}
            {shares.map((s) => (
              <p key={s.id}>
                Expires {scanDate(s.expires_at)}{" "}
                <button
                  onClick={() =>
                    run(async () => {
                      await report("revoke", { share: s.id });
                      setShares(await report("shares"));
                      setLink("");
                    })
                  }
                >
                  Revoke
                </button>
              </p>
            ))}
          </details>
        </>
      )}
    </fieldset>
  );
}
