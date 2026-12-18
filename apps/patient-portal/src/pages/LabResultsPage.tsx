import PatientScans from "@/components/PatientScans";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/utils/supabase";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  FileText,
  Download,
  Search,
  Microscope,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from "lucide-react";

interface LabResult {
  id: string;
  order_id: string;
  test_name: string;
  sample_id: string;
  status: string;
  date: string;
  summary: string;
  comment: string;
  report_url?: string;
  lab_name?: string;
  rows: ResultRow[];
}

interface ResultRow {
  analyte: string;
  value: string;
  range: string;
  flag: "Normal" | "High" | "Low";
}

async function fetchPatientLabResults(userId: string): Promise<LabResult[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("lab_results")
    .select(`
      id,
      order_id,
      test_name,
      sample_id,
      status,
      date:published_at,
      summary,
      comment,
      report_url,
      result_rows:lab_result_rows(analyte,value,range:ref_range,flag,sort_order),
      reporting_lab, sample_reference, lab_orders!inner(patient_id,order_number)
    `)
    .eq("lab_orders.patient_id", userId)
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) {
    console.error("fetchPatientLabResults:", error.message);
    throw error;
  }

  return (data ?? []).map((r: any) => ({
    id: r.id,
    order_id: r.lab_orders?.order_number ?? String(r.order_id),
    test_name: r.test_name ?? "",
    sample_id: r.sample_reference ?? String(r.sample_id),
    status: r.status,
    date: r.date,
    summary: r.summary ?? "",
    comment: r.comment ?? "",
    report_url: r.report_url,
    lab_name: r.reporting_lab ?? "Laboratory",
    rows: Array.isArray(r.result_rows) ? r.result_rows.sort((a, b) => a.sort_order - b.sort_order) : [],
  }));
}

function FlagBadge({ flag }: { flag: string }) {
  if (flag === "High" || flag === "Critical") {
    return (
      <Badge variant="destructive" className="text-xs">
        <AlertTriangle className="mr-1 h-3 w-3" />
        {flag}
      </Badge>
    );
  }
  if (flag === "Low") {
    return (
      <Badge variant="outline" className="border-amber-500 text-amber-600 text-xs">
        <AlertTriangle className="mr-1 h-3 w-3" />
        Low
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-green-500 text-green-600 text-xs">
      <CheckCircle2 className="mr-1 h-3 w-3" />
      Normal
    </Badge>
  );
}

export default function LabResultsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <PatientScans reportsOnly />
      <LabResults />
    </div>
  );
}

function LabResults() {
  const { user } = useAuth();
  const [downloadError, setDownloadError] = useState("");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("all");

  const { data: results = [], isLoading, isError } = useQuery({
    queryKey: ["patient-lab-results", user?.id],
    queryFn: () => fetchPatientLabResults(user!.id),
    enabled: !!user?.id,
  });

  const filtered = results.filter((r) => {
    const matchSearch =
      !search ||
      r.test_name.toLowerCase().includes(search.toLowerCase()) ||
      r.lab_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.sample_id.toLowerCase().includes(search.toLowerCase());

    if (dateFilter === "all") return matchSearch;

    const resultDate = new Date(r.date);
    const now = new Date();
    if (dateFilter === "30d") {
      return matchSearch && now.getTime() - resultDate.getTime() <= 30 * 86400000;
    }
    if (dateFilter === "90d") {
      return matchSearch && now.getTime() - resultDate.getTime() <= 90 * 86400000;
    }
    return matchSearch;
  });

  async function handleDownload(result: LabResult) {
    if (result.report_url) {
      setDownloadError("");
      // Older rows may contain a public URL. Re-sign the object in the private bucket.
      const path = result.report_url.split("/object/public/lab-results/").pop()!;
      const signed = await supabase?.storage.from("lab-results").createSignedUrl(path, 60, { download: true });
      if (signed?.data) window.location.assign(signed.data.signedUrl);
      else setDownloadError("Unable to download this report. Please try again.");
    }
  }

  if (isError) return <p role="alert">Unable to load your reports. Please try again.</p>;
  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
          <p className="text-sm text-muted-foreground">Loading your lab results…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {downloadError && <p role="alert">{downloadError}</p>}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
          <Microscope className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Lab Results</h1>
          <p className="text-sm text-muted-foreground">
            View your published laboratory test results
          </p>
        </div>
      </div>

      {results.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16">
            <FileText className="h-12 w-12 text-muted-foreground/40" />
            <p className="text-muted-foreground">No lab results available yet</p>
            <p className="text-sm text-muted-foreground">
              Results will appear here once your laboratory publishes them.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by test name or lab…"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All time</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Accordion type="single" collapsible className="space-y-3">
            {filtered.map((result) => (
              <AccordionItem key={result.id} value={result.id} className="rounded-lg border">
                <AccordionTrigger className="px-4 py-3 hover:no-underline">
                  <div className="flex flex-1 items-center justify-between pr-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-green-100">
                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                      </div>
                      <div className="text-left">
                        <p className="font-medium">{result.test_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {result.lab_name} • {result.sample_id}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right text-sm text-muted-foreground">
                        <Clock className="mr-1 inline h-3 w-3" />
                        {new Date(result.date).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4">
                  {result.summary && (
                    <p className="mb-3 text-sm text-muted-foreground">{result.summary}</p>
                  )}

                  {result.rows.length > 0 && (
                    <div className="mb-4 overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Analyte</TableHead>
                            <TableHead>Result</TableHead>
                            <TableHead>Reference Range</TableHead>
                            <TableHead>Flag</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {result.rows.map((row, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-medium">{row.analyte}</TableCell>
                              <TableCell>{row.value}</TableCell>
                              <TableCell className="text-muted-foreground">
                                {row.range}
                              </TableCell>
                              <TableCell>
                                <FlagBadge flag={row.flag} />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}

                  {result.comment && (
                    <p className="mb-3 text-sm italic text-muted-foreground">
                      {result.comment}
                    </p>
                  )}

                  {result.report_url && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownload(result)}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Download Report (PDF)
                    </Button>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </>
      )}
    </div>
  );
}
