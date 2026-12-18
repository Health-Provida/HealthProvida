import { useWorkspace } from "./data";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { ArrowRight, FileText } from "lucide-react";
import { Card, Heading, Badge, Metrics, Table } from "./ui";
import {
  formatDate,
  performance,
  range,
  reference,
  shift,
  stats,
  week,
} from "./data";

const reports = (
  <Link className="button primary" to="/reports">
    <FileText /> View reports
  </Link>
);
function Distribution({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="distribution">
      {rows.map(([name, value]) => (
        <div key={name}>
          <div className="spread">
            <span>{name}</span>
            <b>{value}</b>
          </div>
          <progress max={max} value={value}>
            {value}
          </progress>
        </div>
      ))}
    </div>
  );
}
export function Overview() {
  const { data, period } = useWorkspace();
  const s = stats(data.bookings, data.ratings);
  const providers = performance(data);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Africa/Lagos",
    }).format(new Date()),
  );
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const daily = [];
  for (let day = period.start; day <= period.end; day = shift(day, 1)) {
    daily.push({
      day: formatDate(day).slice(0, 6),
      bookings: data.bookings.filter((b) => b.day === day).length,
    });
  }
  const outcomes: [string, number, string][] = [
    ["Attended", s.attended, "#287a45"],
    ["Cancelled", s.cancelled, "#8bc9a3"],
    ["No-show", s.no_show, "#cedbd3"],
    [
      "Upcoming / pending",
      s.total - s.attended - s.cancelled - s.no_show,
      "#eaf0ec",
    ],
  ];
  let angle = 0;
  const segments = outcomes
    .map(([, amount, colour]) => {
      const start = angle;
      angle += (amount / (s.total || 1)) * 360;
      return colour + " " + start + "deg " + angle + "deg";
    })
    .join(",");
  return (
    <>
      <Heading
        title={greeting + ", " + data.account.name.split(" ")[0]}
        description="Here’s what’s happening across your healthcare network."
      >
        {reports}
      </Heading>
      <Metrics
        items={[
          ["Member bookings", s.total, "In the selected period"],
          [
            "Attendance rate",
            s.rate,
            s.attended + " attended of " + s.total + " booked",
          ],
          [
            "Verified eligibility",
            s.verified,
            s.pending + " pending concierge review",
          ],
          ["Network providers", providers.length, "Active facilities"],
        ]}
      />
      <div className="split">
        <Card
          title="Appointment activity"
          action={<small>Bookings · WAT</small>}
        >
          {s.total ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={daily}
                  margin={{ left: -24, right: 6, top: 8, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#e4eae6"
                    strokeDasharray="4 4"
                  />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    minTickGap={20}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip cursor={{ fill: "#f1faf4" }} />
                  <Bar
                    dataKey="bookings"
                    fill="#8bc9a3"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={46}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty">No bookings in this period.</div>
          )}
        </Card>
        <Card title="Appointment outcomes">
          <div className="outcomes">
            <div
              className="donut"
              style={{
                background: s.total
                  ? "conic-gradient(" + segments + ")"
                  : "#eaf0ec",
              }}
            >
              <div>
                <strong>{s.rate}</strong>
                <small>Attended</small>
              </div>
            </div>
            <div className="legend">
              {outcomes.map(([label, value, color]) => (
                <div className="row" key={label}>
                  <i style={{ background: color }} />
                  {label}
                  <b>{value}</b>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
      <div className="split">
        <Card
          title="Provider performance summary"
          action={
            <Link className="link" to="/performance">
              View all
            </Link>
          }
        >
          <Table
            headers={[
              "Provider",
              "Location",
              "Attended",
              "Avg wait",
              "Rating",
              "Action",
            ]}
            rows={providers
              .filter((p) => p.total)
              .slice(0, 5)
              .map((p) => [
                p.name,
                p.location,
                p.attended,
                p.average,
                p.score,
                <Link className="link" to={"/providers/" + p.id}>
                  View details
                </Link>,
              ])}
            empty="No provider activity recorded."
          />
        </Card>
        <Card
          title="Eligibility overview"
          action={
            <Link className="link" to="/eligibility">
              View all
            </Link>
          }
        >
          <Distribution
            rows={[
              ["Verified", s.verified],
              ["Pending verification", s.pending],
              ["Not verified", s.not_verified],
            ]}
          />
          <small>Based on HealthProvida Concierge records.</small>
        </Card>
      </div>
      {data.weeks[0] && (
        <div className="notice spread">
          <div>
            <h3>Latest weekly report</h3>
            {range(week(data.weeks[0]))} (WAT)
          </div>
          <Link className="button" to={"/reports/" + data.weeks[0]}>
            View report <ArrowRight />
          </Link>
        </div>
      )}
      <Card
        title="Recent member bookings"
        action={
          <Link to="/bookings" className="link">
            View all
          </Link>
        }
      >
        <Table
          headers={[
            "Booking ref",
            "Member ID",
            "Provider",
            "Appointment",
            "Attendance",
          ]}
          rows={data.bookings.slice(0, 5).map((b) => [
            <Link className="link" to={"/bookings/" + b.id}>
              <code>{reference(b.id)}</code>
            </Link>,
            <code>{b.member}</code>,
            data.providers.find((p) => p.id === b.provider)?.name,
            formatDate(b.day) + " · " + b.time + " WAT",
            <Badge value={b.status} />,
          ])}
        />
      </Card>
    </>
  );
}

export function Performance() {
  const { data, period } = useWorkspace();
  const s = stats(data.bookings, data.ratings);
  const providers = performance(data);
  const waits = providers
    .filter((p) => p.wait !== null)
    .sort((a, b) => b.wait! - a.wait!)
    .slice(0, 6);
  return (
    <>
      <Heading
        title="Provider performance"
        description="Attendance, recorded waiting times and aggregate member ratings across your network."
      >
        {reports}
      </Heading>
      <Metrics
        items={[
          [
            "Attendance rate",
            s.rate,
            s.attended + " of " + s.total + " booked",
          ],
          ["Average waiting time", s.average, s.samples + " recorded visits"],
          ["Average rating", s.score, s.responses + " member ratings"],
          ["Attended appointments", s.attended, range(period)],
        ]}
      />
      <div className="split">
        <Card
          title="Average waiting time"
          action={<small>Minutes · Highest six</small>}
        >
          {waits.length ? (
            <Distribution rows={waits.map((p) => [p.name, p.wait!])} />
          ) : (
            <div className="empty">No waiting times recorded.</div>
          )}
        </Card>
        <Card title="Member ratings">
          <Distribution
            rows={[5, 4, 3, 2, 1].map((n) => [
              n === 1 ? "1 star" : n + " stars",
              data.ratings
                .filter((r) => r.stars === n)
                .reduce((sum, r) => sum + r.count, 0),
            ])}
          />
        </Card>
      </div>
      <Card title="Provider activity">
        <Table
          headers={[
            "Provider",
            "Type",
            "Bookings",
            "Attended",
            "Attendance",
            "Avg wait",
            "Avg rating",
            "Action",
          ]}
          rows={providers.map((p) => [
            p.name,
            p.kind,
            p.total,
            p.attended,
            p.rate,
            p.average,
            p.score,
            <Link className="link" to={"/providers/" + p.id}>
              View details
            </Link>,
          ])}
        />
      </Card>
    </>
  );
}
