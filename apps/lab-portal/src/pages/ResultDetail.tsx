import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { PageHeader, Surface } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { resultStatusLabel } from "@/lib/lab-data";
import { useLab } from "@/lib/lab-store";
import { downloadLabResultPdf, generateLabResultPdf } from "@/lib/pdf-generator";
import { useAuth } from "@/context/AuthContext";
import type { LabResult } from "@/lib/lab-data";
import { saveResult } from "@/lib/supabase-services";
import { edge, download, wat } from "@/lib/lab-workflow";

export default function ResultDetail() {
  const { resultId } = useParams<{ resultId: string }>();
  const { results } = useLab();
  const result = results.find((r) => r.id === resultId);

  if (!result) {
    return (
      <AppShell>
        <PageHeader title="Result not found" subtitle={`No result matches ${resultId}.`} />
        <Button asChild variant="outline">
          <Link to="/results">Back to results</Link>
        </Button>
      </AppShell>
    );
  }

  return <ReportEditor key={result.id} saved={result} />;
}

function ReportEditor({ saved }: { saved: LabResult }) {
  const { refresh } = useLab();
  const { user, currentLab, labId, staffRole } = useAuth();
  const [draft, setDraft] = useState(saved);
  const [publishing, setPublishing] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [file, setFile] = useState<File>();
  const result = saved.reportPath || saved.status === "published" ? saved : draft;
  const updateResult = (patch: Partial<LabResult>) =>
    setDraft((previous) => ({ ...previous, ...patch }));
  const options = {
    labName: currentLab?.name ?? "Laboratory",
    labAddress: currentLab?.address,
    labPhone: currentLab?.phone,
    scientistName: user?.user_metadata?.full_name || user?.email,
  };
  async function getLogo() {
    const response = await fetch(import.meta.env.BASE_URL + "health-provida-icon.png");
    if (!response.ok) throw new Error("Unable to load report logo");
    return new Uint8Array(await response.arrayBuffer());
  }
  async function save(publish: boolean) {
    setPublishing(true);
    setUploadError("");
    try {
      if (publish) {
        if (
          !file &&
          (!result.rows.length || result.rows.some((r) => !r.value.trim() || !r.analyte.trim()))
        )
          throw Error("Enter each analyte and value or choose a PDF.");
        const report =
          file ??
          generateLabResultPdf(result, {
            ...options,
            logo: await getLogo(),
            verifiedAt: new Date().toISOString(),
          });
        const body = new FormData();
        body.set("action", "report");
        body.set("id", result.id);
        body.set("file", report, file?.name ?? "report.pdf");
        body.set("draft", JSON.stringify(result));
        await edge("lab-report", body);
      } else await saveResult(result);
      const records = await refresh();
      const stored = records.results.find((r) => r.id === result.id);
      if (stored) setDraft(stored);
      toast.success(
        publish
          ? stored?.status === "published"
            ? "Results published"
            : "PDF received. Remaining reports are still private."
          : "Draft saved",
      );
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Unable to save report");
    } finally {
      setPublishing(false);
    }
  }
  const readOnly = !!result.reportPath || result.status === "published";

  return (
    <AppShell>
      <Link
        to="/results"
        className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-brand-blue"
      >
        <ArrowLeft className="h-4 w-4" /> Back to results
      </Link>

      {uploadError && (
        <p className="mb-4 text-destructive" role="alert">
          {uploadError}
        </p>
      )}
      {readOnly && result.status !== "published" && (
        <p role="status">PDF received. Waiting for the remaining tests before release.</p>
      )}
      {!readOnly && (
        <div className="lab-box mb-6">
          <label className="grid gap-2">
            Upload a finished report (PDF, up to 10 MB)
            <input
              type="file"
              accept="application/pdf"
              disabled={publishing}
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
          <p>
            Or enter values below to generate a PDF. Submitting the final test releases all results
            to the patient.
          </p>
        </div>
      )}
      <PageHeader
        title={`${result.test} — ${result.patientName}`}
        subtitle={`${result.orderId} · Sample ${result.sampleId} · ${wat(result.date)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={result.status} label={resultStatusLabel[result.status]} />
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  if (readOnly) {
                    download(
                      await edge<Blob>("lab-report", { action: "download", id: saved.id }),
                      "report.pdf",
                    );
                  } else
                    downloadLabResultPdf(result, {
                      ...options,
                      logo: await getLogo(),
                      scientistName: undefined,
                    });
                } catch (error) {
                  toast.error(String(error));
                }
              }}
            >
              <Download className="mr-1.5 h-4 w-4" /> Download PDF
            </Button>
            {!readOnly && (
              <>
                <Button variant="outline" disabled={publishing} onClick={() => save(false)}>
                  Save draft
                </Button>
                <Button
                  className="bg-brand-green hover:bg-brand-green/90"
                  disabled={publishing || !["lab_admin", "lab_scientist"].includes(staffRole ?? "")}
                  onClick={() => save(true)}
                >
                  {publishing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  {file ? "Submit PDF" : "Generate and submit PDF"}
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Surface className="lg:col-span-2" title="Analyte values">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[13.5px]">
              <thead className="border-b border-border text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Analyte</th>
                  <th className="px-5 py-3 font-medium">Value</th>
                  <th className="px-5 py-3 font-medium">Reference range</th>
                  <th className="px-5 py-3 font-medium">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.rows.map((row, i) => (
                  <tr key={i}>
                    <td className="px-5 py-3 text-foreground">
                      {readOnly ? (
                        row.analyte
                      ) : (
                        <Input
                          aria-label="Analyte"
                          value={row.analyte}
                          onChange={(e) =>
                            updateResult({
                              rows: result.rows.map((r, n) =>
                                n === i ? { ...r, analyte: e.target.value } : r,
                              ),
                            })
                          }
                        />
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <Input
                        aria-label="Analyte value"
                        value={row.value}
                        readOnly={readOnly}
                        onChange={(e) =>
                          updateResult({
                            rows: result.rows.map((r, idx) =>
                              idx === i ? { ...r, value: e.target.value } : r,
                            ),
                          })
                        }
                        className="h-9 w-40"
                      />
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {readOnly ? (
                        row.range
                      ) : (
                        <Input
                          aria-label="Reference range"
                          value={row.range}
                          onChange={(e) =>
                            updateResult({
                              rows: result.rows.map((r, n) =>
                                n === i ? { ...r, range: e.target.value } : r,
                              ),
                            })
                          }
                        />
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <select
                        aria-label="Result flag"
                        disabled={readOnly}
                        value={row.flag}
                        onChange={(e) =>
                          updateResult({
                            rows: result.rows.map((r, n) =>
                              n === i ? { ...r, flag: e.target.value as typeof row.flag } : r,
                            ),
                          })
                        }
                      >
                        {["Normal", "Low", "High", "Critical"].map((flag) => (
                          <option key={flag}>{flag}</option>
                        ))}
                      </select>
                    </td>
                    {!readOnly && (
                      <td>
                        <Button
                          variant="ghost"
                          aria-label={"Remove analyte " + (i + 1)}
                          onClick={() =>
                            updateResult({ rows: result.rows.filter((_, n) => n !== i) })
                          }
                        >
                          Remove
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!readOnly && (
              <Button
                variant="outline"
                onClick={() =>
                  updateResult({
                    rows: [...result.rows, { analyte: "", value: "", range: "", flag: "Normal" }],
                  })
                }
              >
                Add analyte
              </Button>
            )}
          </div>
        </Surface>

        <div className="space-y-6">
          <Surface title="Summary">
            <div className="px-5 py-4">
              <Textarea
                value={result.summary}
                readOnly={readOnly}
                placeholder="Short summary of findings"
                onChange={(e) => updateResult({ summary: e.target.value })}
                rows={4}
              />
            </div>
          </Surface>
          <Surface title="Clinical interpretation">
            <div className="px-5 py-4">
              <Textarea
                value={result.comment}
                readOnly={readOnly}
                placeholder="Pathologist comment"
                onChange={(e) => updateResult({ comment: e.target.value })}
                rows={5}
              />
            </div>
          </Surface>
        </div>
      </div>
    </AppShell>
  );
}
