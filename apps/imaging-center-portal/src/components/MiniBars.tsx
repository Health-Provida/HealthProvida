import { usePortal } from "@/lib/workspace";
import { day } from "@/lib/api";
export function MiniBars() {
  const { appointments, orders } = usePortal();
  const start = new Date(day() + "T12:00:00Z");
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const counts = Array.from({ length: 7 }, (_, i) => {
    const date = day(new Date(start.getTime() + i * 86400000));
    const booked = appointments.filter((a) => day(a.date) === date && a.status !== "Cancelled");
    return [
      booked.length,
      booked.filter((a) => orders.some((o) => o.appointmentId === a.id && o.status !== "Cancelled"))
        .length,
    ];
  });
  const max = Math.max(1, ...counts.flat());
  const first = counts.map((c) => (100 * c[0]) / max),
    second = counts.map((c) => (100 * c[1]) / max);
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <>
      <div className="chart-area">
        <div className="chart-gridlines">
          <span />
          <span />
          <span />
          <span />
        </div>
        {labels.map((label, index) => (
          <div className="chart-column" key={label} title={counts[index].join(" / ")}>
            <div className="flex h-full w-full items-end justify-center gap-1">
              <div className="chart-bar" style={{ height: `${first[index] ?? 10}%` }} />
              <div className="chart-bar secondary" style={{ height: `${second[index] ?? 10}%` }} />
            </div>
            <span className="chart-label">{label}</span>
          </div>
        ))}
      </div>
      <div className="legend">
        <span>
          <i className="legend-dot" />
          Bookings
        </span>
        <span>
          <i className="legend-dot soft" />
          Orders
        </span>
      </div>
    </>
  );
}
