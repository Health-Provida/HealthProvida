import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Info,
  Search,
} from "lucide-react";
import { labels } from "./data";

export function Heading({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="spread heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}
export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"card " + className}>
      {title && (
        <div className="spread section-title">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Badge({ value }: { value: keyof typeof labels }) {
  return <span className={"badge " + value}>{labels[value]}</span>;
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <Info />
      <div>{children}</div>
    </div>
  );
}
export function Metrics({
  items,
}: {
  items: [string, ReactNode, ReactNode?][];
}) {
  return (
    <div className={"metrics " + (items.length === 3 ? "three" : "")}>
      {items.map(([label, value, detail]) => (
        <div className="card" key={label}>
          <span className="muted">{label}</span>
          <strong>{value}</strong>
          {detail && <small>{detail}</small>}
        </div>
      ))}
    </div>
  );
}
export function Fields({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? "Not available"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Back({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="button">
      <ArrowLeft />
      {children}
    </Link>
  );
}
export function Missing({ to }: { to: string }) {
  return (
    <Card title="Record unavailable">
      <p>This record is outside your current workspace or has been removed.</p>
      <Back to={to}>Return to list</Back>
    </Card>
  );
}
export function Table({
  headers,
  rows,
  pageSize = 10,
  empty = "No records to display.",
}: {
  headers: string[];
  rows: ReactNode[][];
  pageSize?: number;
  empty?: string;
}) {
  const [number, set] = useState(0);
  const pages = Math.ceil(rows.length / pageSize);
  const page = Math.max(0, Math.min(pages - 1, number));
  const start = page * pageSize;
  if (!rows.length) return <div className="empty">{empty}</div>;
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + pageSize).map((row, i) => (
              <tr key={i}>
                {row.map((v, k) => (
                  <td key={k}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="spread pagination">
          <small>
            Showing {start + 1}–
            {start + Math.min(rows.length - start, pageSize)} of {rows.length}
          </small>
          <div className="row">
            <button
              aria-label="Previous page"
              disabled={!page}
              onClick={() => set(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page + 1} / {pages}
            <button
              aria-label="Next page"
              disabled={page + 1 >= pages}
              onClick={() => set(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
export function Filter({
  value,
  set,
  all,
  options,
}: {
  value: string;
  set: (v: string) => void;
  all: string;
  options: [string, string][];
}) {
  return (
    <select
      aria-label={all}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{all}</option>
      {options.map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </select>
  );
}
export function SearchBox({
  placeholder,
  value,
  set,
}: {
  placeholder: string;
  value: string;
  set: (v: string) => void;
}) {
  return (
    <span className="control">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </span>
  );
}
