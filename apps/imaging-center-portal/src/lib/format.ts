import { day } from "./api";
export function sameDay(a: string, b: Date) {
  return day(a) === day(b);
}
export function money(value: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}
export function exportCsv(name: string, rows: object[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0] ?? {});
  const escape = (value: unknown) =>
    '"' +
    String(value ?? "")
      .replace(/^[=+@\t\r-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const content = [
    headers.map(escape).join(","),
    ...rows.map((row) =>
      headers.map((header) => escape((row as Record<string, unknown>)[header])).join(","),
    ),
  ].join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
