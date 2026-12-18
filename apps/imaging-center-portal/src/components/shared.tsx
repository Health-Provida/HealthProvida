import { Children, type ReactNode } from "react";
import { CalendarDays, MoreHorizontal } from "lucide-react";
function badgeTone(value: string) {
  if (
    [
      "Confirmed",
      "Checked in",
      "Attended",
      "Eligible",
      "Settled",
      "Paid",
      "Completed",
      "Active",
      "Verified",
      "Available",
      "Resolved",
    ].includes(value)
  )
    return "status-good";
  if (
    [
      "Pending",
      "New",
      "Processing",
      "Result ready",
      "Invitation sent",
      "More information needed",
      "Submitted",
      "Held",
    ].includes(value)
  )
    return "status-warn";
  if (
    ["Accepted", "Scan performed", "HMO", "Paid online", "Awaiting approval", "Open"].includes(
      value,
    )
  )
    return "status-info";
  if (["Cancelled", "No-show", "Refund pending", "Failed", "Not eligible"].includes(value))
    return "status-bad";
  return "";
}
export function Badge({ children }: { children: ReactNode }) {
  return <span className={`status-badge ${badgeTone(String(children))}`}>{children}</span>;
}
export function PageHeader({
  title,
  subtitle,
  eyebrow = "IMAGING CENTRE",
  children,
}: {
  title: string;
  subtitle: string;
  eyebrow?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>
      <div className="action-row heading-actions">{children}</div>
    </div>
  );
}
export function SectionHead({
  title,
  meta,
  action,
}: {
  title: string;
  meta?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        <h2 className="section-title">{title}</h2>
        {meta && <p className="section-meta">{meta}</p>}
      </div>
      {action}
    </div>
  );
}
export function StatCard({
  title,
  value,
  note,
  icon: Icon,
  trend,
}: {
  title: string;
  value: string | number;
  note: string;
  icon: typeof CalendarDays;
  trend?: string;
}) {
  return (
    <div className="card metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <span className="metric-icon">
          <Icon size={15} />
        </span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">
        {trend && <span className="metric-up">{trend}</span>}
        {note}
      </div>
    </div>
  );
}
export function DataTable({
  headers,
  children,
  empty = "No records found.",
}: {
  headers: string[];
  children: ReactNode;
  empty?: string;
}) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Children.count(children) ? (
            children
          ) : (
            <tr>
              <td className="empty-state" colSpan={headers.length}>
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
export function ActionDots({ onClick }: { onClick: () => void }) {
  return (
    <button
      className="icon-button"
      aria-label="More actions"
      title="More actions"
      onClick={onClick}
    >
      <MoreHorizontal size={16} />
    </button>
  );
}
export function InfoPair({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-[9.5px] text-muted-foreground">{label}</span>
      <strong className="mt-1 block text-[10.5px] font-semibold">{value}</strong>
    </div>
  );
}
