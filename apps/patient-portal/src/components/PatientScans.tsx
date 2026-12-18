import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Download, ScanLine } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  downloadReport,
  money,
  patientScans,
  scanDate,
  time,
} from "@/utils/imaging";
import { payForImaging, verifyPayment } from "@/utils/paystack";

export default function PatientScans({
  reportsOnly = false,
}: {
  reportsOnly?: boolean;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scans = useQuery({
    queryKey: ["patient-scans", user?.id],
    queryFn: patientScans,
    enabled: !!user,
    gcTime: 0,
    refetchInterval: 30000,
  });

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      await client.invalidateQueries({ queryKey: ["patient-scans", user?.id] });
      setBusy(false);
    }
  }

  const records = (scans.data ?? []).filter(
    (scan) => !reportsOnly || scan.result_path,
  );
  return (
    <section
      aria-label="My scans"
      className="mb-6 rounded-2xl border border-teal-100 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <ScanLine className="text-teal-700" />{" "}
          {reportsOnly ? "Imaging results" : "My scans"}
        </h2>
        <Link
          className="text-sm font-semibold text-blue-700 hover:underline"
          to={reportsOnly ? "/appointments" : "/imaging"}
        >
          {reportsOnly ? "Track my scans" : "Find a scan"}
        </Link>
      </div>
      {scans.isLoading && <p role="status">Loading scans…</p>}
      {scans.isError && (
        <p role="alert">
          {scans.error.message}{" "}
          <button className="underline" onClick={() => scans.refetch()}>
            Retry
          </button>
        </p>
      )}
      {!records.length && scans.isSuccess && (
        <p className="mt-2 text-sm text-gray-600">
          {reportsOnly
            ? "Your reports will appear here after the centre completes its review."
            : "You have no scan bookings yet."}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {records.map((scan) => (
        <article
          key={scan.reference}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm text-gray-600"
        >
          <div className="min-w-0 space-y-1">
            <h3 className="font-semibold text-gray-900">
              {scan.service} · {scan.center_name}
            </h3>
            <p>
              {scanDate(scan.starts_at)} at {time(scan.starts_at)} WAT ·{" "}
              {scan.location}, {scan.address}
            </p>
            {scan.state === "completed" ? (
              <>
                <p>
                  {scan.booking_status} ·{" "}
                  {scan.order_status === "Result ready"
                    ? "Report under review"
                    : scan.order_status}{" "}
                  · {scan.payment} {money(scan.price)}
                </p>
                {!reportsOnly && (
                  <p>
                    Booking code{" "}
                    <strong className="tracking-wider text-gray-900">
                      {scan.code}
                    </strong>{" "}
                    · Result turnaround {scan.turnaround}
                  </p>
                )}
              </>
            ) : scan.state === "review" ? (
              <p className="text-amber-800">
                Payment under review. Contact support with this reference before
                paying again.
              </p>
            ) : (
              <p>
                Payment pending · {money(scan.price)} · Held until{" "}
                {time(scan.expires_at)} WAT
              </p>
            )}
            {!reportsOnly && (
              <p className="break-all text-xs">Reference {scan.reference}</p>
            )}
          </div>
          {scan.state === "pending" && (
            <div className="flex flex-wrap gap-3 font-semibold text-blue-700">
              <button
                disabled={busy}
                onClick={() => run(() => verifyPayment(scan.reference))}
              >
                Check payment
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(() =>
                    payForImaging(
                      scan.service_id,
                      scan.starts_at,
                      scan.patient,
                      scan.price,
                    ),
                  )
                }
              >
                Resume payment
              </button>
            </div>
          )}
          {scan.result_path && (
            <button
              disabled={busy}
              className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-60"
              onClick={() =>
                run(() => downloadReport(scan.result_path!, scan.code!))
              }
            >
              <Download size={16} /> Download report
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
