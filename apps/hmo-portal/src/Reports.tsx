import { useWorkspace } from "./data";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, FileText } from "lucide-react";
import { Back, Card, Heading, Metrics, Missing, Notice, Table } from "./ui";
import {
  download,
  formatDate,
  performance,
  range,
  reportRows,
  shift,
  stats,
  week,
  workspace,
  type Workspace,
} from "./data";
async function pdf(data: Workspace, start: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const s = stats(data.bookings, data.ratings);
  const fields = [
    "Provider",
    "Location",
    "Booked",
    "Attended",
    "Attendance",
    "Avg wait",
    "Avg rating",
  ];
  const widths = [77, 50, 27, 30, 33, 28, 28];
  function header() {
    doc.setFillColor(221, 243, 228).rect(0, 0, 297, 26, "F");
    doc
      .setTextColor(24, 37, 30)
      .setFont("helvetica", "bold")
      .setFontSize(16)
      .text("HealthProvida   /   Weekly utilisation report", 12, 12);
    doc
      .setFontSize(10)
      .setFont("helvetica", "normal")
      .text(range(week(start)) + " (WAT)", 12, 20);
    doc.text(data.account.organisation.slice(0, 60), 285, 20, {
      align: "right",
    });
    doc.text(
      "Bookings  " +
        s.total +
        "      Attended  " +
        s.attended +
        "  (" +
        s.rate +
        ")      Cancelled  " +
        s.cancelled +
        "      No-show  " +
        s.no_show +
        "      Average wait  " +
        s.average +
        "      Average rating  " +
        s.score,
      12,
      36,
    );
    doc.text(
      "Concierge eligibility      Verified  " +
        s.verified +
        "      Pending  " +
        s.pending +
        "      Not verified  " +
        s.not_verified,
      12,
      44,
    );
    doc.setFillColor(240, 246, 242).rect(12, 52, 273, 10, "F");
    doc.setFont("helvetica", "bold");
    let x = 14;
    fields.forEach((field, i) => {
      doc.text(field, x, 59);
      x += widths[i];
    });
    doc.setFont("helvetica", "normal");
    doc
      .setFontSize(9)
      .text(
        "Confidential   /   Aggregate activity for authorised HMO staff",
        12,
        202,
      );
    doc.text(String(doc.getNumberOfPages()), 285, 202, { align: "right" });
  }
  header();
  let y = 69;
  for (const p of performance(data).filter((p) => p.total)) {
    const row = [
      p.name,
      p.location,
      String(p.total),
      String(p.attended),
      p.rate,
      p.average,
      p.score,
    ].map((v, i) => doc.splitTextToSize(v, widths[i] - 4) as string[]);
    const height = Math.max(...row.map((lines) => lines.length)) * 4 + 6;
    if (y + height > 195) {
      doc.addPage();
      header();
      y = 69;
    }
    let x = 14;
    row.forEach((lines, i) => {
      doc.text(lines, x, y);
      x += widths[i];
    });
    y += height;
    doc.setDrawColor(228, 234, 230).line(12, y - 6, 285, y - 6);
  }
  doc.save("HMO-week-" + start + ".pdf");
}

function Exports({ start, preview }: { start: string; preview?: Workspace }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function save(type: "csv" | "pdf") {
    setBusy(true);
    setError(false);
    try {
      const period = week(start),
        data = preview ?? (await workspace(period));
      if (!data.weeks.includes(start)) throw new Error("Report unavailable");
      if (type === "csv")
        download("HMO-week-" + start, reportRows(data, period));
      else await pdf(data, start);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="row">
      <button disabled={busy} onClick={() => save("csv")}>
        <Download />
        Export CSV
      </button>
      <button disabled={busy} onClick={() => save("pdf")}>
        <FileText />
        Export PDF
      </button>
      {error && <span role="alert">Export failed. Retry.</span>}
    </div>
  );
}
export function Reports() {
  const { week: start } = useParams();
  const { data, period } = useWorkspace();
  const latest = data.weeks[0];
  if (!start)
    return (
      <>
        <Heading
          title="Reports"
          description="Weekly member activity and provider network reports for completed weeks in Lagos time."
        />
        {latest && (
          <Card
            className="featured"
            title="Latest weekly utilisation report"
            action={<span className="badge verified">Available</span>}
          >
            <p>
              {range(week(latest))} (WAT) · {data.account.organisation}
            </p>
            <div className="row">
              <Link className="button primary" to={"/reports/" + latest}>
                View report
              </Link>
              <Exports start={latest} />
            </div>
          </Card>
        )}
        <Card title="Report history">
          <Table
            headers={[
              "Report",
              "Reporting period",
              "Available from",
              "Status",
              "Action",
            ]}
            rows={data.weeks.map((day) => [
              "Weekly utilisation",
              range(week(day)),
              formatDate(shift(day, 7)),
              <span className="badge verified">Available</span>,
              <Link className="link" to={"/reports/" + day}>
                View report
              </Link>,
            ])}
            empty="Reports appear after the first completed week with shared bookings."
          />
        </Card>
      </>
    );
  if (!data.weeks.includes(start)) return <Missing to="/reports" />;
  const summary = stats(data.bookings, data.ratings);
  return (
    <>
      <Heading
        title="Weekly healthcare utilisation report"
        description={range(period) + " (WAT) · " + data.account.organisation}
      >
        <Back to="/reports">Reports</Back>
        <Exports start={start} preview={data} />
      </Heading>
      <Notice>
        Only bookings currently shared with {data.account.organisation} are
        included. Withdrawn consent is reflected in subsequent exports.
      </Notice>
      <h2>1. Executive summary</h2>
      <Metrics
        items={[
          ["Total bookings", summary.total],
          ["Attended", summary.attended, summary.rate],
          ["Average wait", summary.average],
          ["Average rating", summary.score],
        ]}
      />
      <h2>2. Concierge verification outcomes</h2>
      <Metrics
        items={[
          ["Verified", summary.verified],
          ["Pending verification", summary.pending],
          ["Not verified", summary.not_verified],
        ]}
      />
      <Card title="3. Provider network activity">
        <Table
          headers={[
            "Provider",
            "Location",
            "Bookings",
            "Attended",
            "Attendance",
            "Avg wait",
            "Avg rating",
          ]}
          rows={performance(data)
            .filter((p) => p.total)
            .map((p) => [
              p.name,
              p.location,
              p.total,
              p.attended,
              p.rate,
              p.average,
              p.score,
            ])}
        />
      </Card>
    </>
  );
}
