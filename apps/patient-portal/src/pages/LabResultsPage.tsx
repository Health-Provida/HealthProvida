import PatientScans from "@/components/PatientScans";
import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { labRpc, labFile, wat, input, button, panel, errorMessage } from "@/utils/diagnostics";
type Report = {
  id: number;
  lab: string;
  order: number;
  owner: boolean;
  published: string;
  shares?: { id: string; expires: string }[];
};
function PrivateReport({
  r,
  refresh,
  release,
}: {
  r: Report;
  refresh: () => unknown;
  release?: string;
}) {
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setMessage("");
    try {
      const result = await labFile({ action, id: r.id, code, release, ...extra });
      if (action === "send") {
        setSent(true);
        setMessage("Enter the fresh six-digit code sent to your email.");
      } else if (action === "download" || action === "open") {
        if (!(result instanceof Blob)) throw Error("Unable to open this document.");
        const url = URL.createObjectURL(new Blob([result], { type: "application/pdf" }));
        const a = document.createElement("a");
        a.href = url;
        if (action === "download") a.download = "report.pdf";
        else {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        setCode("");
        setSent(false);
      } else {
        await refresh();
        setMessage(action === "share" ? "Access granted for seven days." : "Access revoked.");
      }
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={panel}>
      <h2 className="font-bold">
        {r.lab || "Laboratory"} · {r.owner ? "Private report" : "Shared report"}
      </h2>
      <p>
        Order {r.order} · {wat(r.published)}
      </p>
      {r.owner && (
        <button className={button} disabled={busy} onClick={() => void act("send")}>
          {sent ? "Resend code" : "Send email code"}
        </button>
      )}
      {sent && (
        <label className="block">
          Email code
          <input
            required
            inputMode="numeric"
            className={input}
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      {(!r.owner || sent) && (
        <div className="flex gap-3">
          {["open", "download"].map((action) => (
            <button
              key={action}
              className={button}
              disabled={busy || (r.owner && code.length !== 6)}
              onClick={() => void act(action)}
            >
              {action === "open" ? "Open PDF" : "Download PDF"}
            </button>
          ))}
        </div>
      )}
      {r.owner && (
        <details>
          <summary>Share with a booked provider</summary>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void act("share", { provider: new FormData(e.currentTarget).get("email") });
            }}
          >
            <label>
              Provider email
              <input className={input} type="email" name="email" required />
            </label>
            <button className={button} disabled={busy}>
              Allow access for seven days
            </button>
          </form>
          {r.shares?.map((s) => (
            <p key={s.id}>
              Until {wat(s.expires)} ·{" "}
              <button
                className="underline"
                disabled={busy}
                onClick={() => void act("revoke", { share: s.id })}
              >
                Revoke access
              </button>
            </p>
          ))}
        </details>
      )}
      {message && <p role="status">{message}</p>}
    </article>
  );
}
export default function LabResultsPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const release = params.get("release");
  const reports = useQuery({
    queryKey: ["private-lab-reports", user?.id],
    enabled: !!user,
    gcTime: 0,
    queryFn: () => labRpc<Report[]>("my_lab_reports"),
  });
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <PatientScans reportsOnly />
      <h1 className="text-2xl font-bold">Lab results</h1>
      {release && (
        <Link className="underline" to="/results">
          View all results
        </Link>
      )}
      {reports.error && (
        <button onClick={() => void reports.refetch()}>Results unavailable. Retry</button>
      )}
      {reports.data?.length === 0 && <p>No reports released yet.</p>}
      {reports.data
        ?.filter((r) => !release || String(r.order) === release)
        .map((r) => (
          <PrivateReport
            key={r.id}
            r={r}
            refresh={reports.refetch}
            release={release ?? undefined}
          />
        ))}
    </div>
  );
}
