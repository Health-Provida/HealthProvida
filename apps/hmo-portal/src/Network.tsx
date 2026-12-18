import { useWorkspace } from "./data";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { HeartPulse, ArrowRight } from "lucide-react";
import { performance, type Provider, type Plan } from "./data";
import {
  Heading,
  Metrics,
  Filter,
  Table,
  SearchBox,
  Card,
  Fields,
  Back,
  Missing,
  Notice,
} from "./ui";

function names(p: Provider, plans: Plan[]) {
  return (
    plans
      .filter((plan) => p.plans.includes(plan.code))
      .map((plan) => plan.name)
      .join(", ") || "—"
  );
}
const providerLink = (p: Provider) => (
  <Link className="link" to={"/providers/" + p.id}>
    View details
  </Link>
);
const planLink = (p: Plan) => (
  <Link className="link" to={"/plans/" + p.code}>
    View details
  </Link>
);
const coverage = (p: Plan) => (
  <span className={"badge " + (p.summary ? "verified" : "pending")}>
    {p.summary ? "Available" : "Partial"}
  </span>
);

export function Network() {
  const { data } = useWorkspace();
  const [q, find] = useState(""),
    [kind, setKind] = useState(""),
    [where, setWhere] = useState("");
  const providers = performance(data);
  const options = (field: "kind" | "location") =>
    Array.from(new Set(providers.map((p) => p[field])))
      .sort()
      .map((v) => [v, v] as [string, string]);
  const filtered = providers.filter(
    (p) =>
      (!kind || p.kind === kind) &&
      (!where || p.location === where) &&
      p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const count = (kind: string) =>
    providers.filter((p) => p.kind === kind).length;
  return (
    <>
      <Heading
        title="Provider network"
        description={
          "Active healthcare facilities linked to " +
          data.account.organisation +
          "."
        }
      >
        <Link className="button primary" to="/performance">
          Provider performance <ArrowRight />
        </Link>
      </Heading>
      <Metrics
        items={[
          ["Network providers", providers.length],
          ["Hospitals", count("Hospital")],
          ["Clinics", count("Clinic")],
          ["Diagnostic centres", count("Diagnostic Center")],
        ]}
      />
      <Card>
        <div className="filters">
          <SearchBox value={q} set={find} placeholder="Search providers" />
          <Filter
            all="All types"
            value={kind}
            set={setKind}
            options={options("kind")}
          />
          <Filter
            all="All locations"
            value={where}
            set={setWhere}
            options={options("location")}
          />
          <button
            className="link plain"
            onClick={() => {
              find("");
              setKind("");
              setWhere("");
            }}
          >
            Clear filters
          </button>
        </div>
        <Table
          key={JSON.stringify([q, kind, where])}
          headers={[
            "Provider",
            "Type",
            "Location",
            "Associated plans",
            "Avg wait",
            "Avg rating",
            "Action",
          ]}
          rows={filtered.map((p) => [
            p.name,
            p.kind,
            p.location,
            names(p, data.plans),
            p.average,
            p.score,
            providerLink(p),
          ])}
          empty="No matching providers."
        />
      </Card>
    </>
  );
}
export function ProviderDetails() {
  const { data } = useWorkspace(),
    { id } = useParams();
  const p = performance(data).find((p) => String(p.id) === id);
  const [tab, setTab] = useState("Overview");
  if (!p) return <Missing to="/providers" />;
  return (
    <>
      <Heading title={p.name} description={p.kind + " · " + p.location}>
        <Back to="/providers">Provider network</Back>
        <Link className="button primary" to="/performance">
          View performance
        </Link>
      </Heading>
      <Metrics
        items={[
          ["Member bookings", p.total],
          ["Attendance rate", p.rate],
          ["Average waiting time", p.average],
          ["Average member rating", p.score],
        ]}
      />
      <div className="tabs">
        {["Overview", "Network coverage", "Performance"].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Overview" && (
        <Card title="Facility information">
          <Fields
            items={[
              ["Facility address", p.address],
              ["Public contact", p.phone],
              ["Facility type", p.kind],
              ["Service categories", p.services.join(", ") || "—"],
            ]}
          />
        </Card>
      )}
      {tab !== "Performance" && (
        <Card title="Associated HMO plans">
          <Table
            headers={["Plan name", "Plan reference", "Action"]}
            rows={data.plans
              .filter((plan) => p.plans.includes(plan.code))
              .map((plan) => [
                plan.name,
                <code>{plan.code}</code>,
                planLink(plan),
              ])}
          />
        </Card>
      )}
      {tab !== "Network coverage" && (
        <Card title="Cohort performance">
          <Fields
            items={[
              ["Attended appointments", p.attended + " of " + p.total],
              [
                "Average waiting time",
                p.average + " · " + p.samples + " samples",
              ],
              ["Member rating", p.score + " · " + p.responses + " responses"],
            ]}
          />
        </Card>
      )}
    </>
  );
}
export function Plans() {
  const { data } = useWorkspace();
  const count = (plan: Plan) =>
    data.providers.filter((p) => p.plans.includes(plan.code)).length;
  return (
    <>
      <Heading
        title="Plans & coverage"
        description={
          "Plans and mapped provider networks for " +
          data.account.organisation +
          "."
        }
      />
      <div className="plan-grid">
        {data.plans.map((plan) => (
          <Card key={plan.code}>
            <div className="spread">
              <span className="icon">
                <HeartPulse />
              </span>
              {coverage(plan)}
            </div>
            <h2>{plan.name}</h2>
            <code>{plan.code}</code>
            <p>{count(plan)} mapped providers</p>
            <Link to={"/plans/" + plan.code} className="button primary">
              View plan <ArrowRight />
            </Link>
          </Card>
        ))}
      </div>
      <Card title="Plan directory">
        <Table
          headers={[
            "Plan name",
            "Reference",
            "Network providers",
            "Coverage information",
            "Action",
          ]}
          rows={data.plans.map((plan) => [
            plan.name,
            <code>{plan.code}</code>,
            count(plan),
            coverage(plan),
            planLink(plan),
          ])}
          empty="No plans have been mapped to your organisation yet."
        />
      </Card>
    </>
  );
}
export function PlanDetails() {
  const { code } = useParams(),
    { data } = useWorkspace();
  const plan = data.plans.find((p) => p.code === code);
  if (!plan) return <Missing to="/plans" />;
  const providers = data.providers.filter((p) => p.plans.includes(plan.code));
  return (
    <>
      <Heading
        title={plan.name}
        description={
          data.account.organisation +
          " · " +
          providers.length +
          " associated providers"
        }
      >
        <Back to="/plans">Back to plans</Back>
      </Heading>
      <Card title="Coverage information" action={coverage(plan)}>
        <Fields
          items={[
            ["Plan reference", <code>{plan.code}</code>],
            [
              "General plan scope",
              plan.summary ||
                "Detailed coverage information is not available for this plan.",
            ],
          ]}
        />
      </Card>
      <Notice>
        Eligibility verification does not authorise treatment or guarantee
        coverage for a specific service.
      </Notice>
      <Card title="Associated providers">
        <Table
          headers={["Provider", "Type", "Location", "Action"]}
          rows={providers.map((p) => [
            p.name,
            p.kind,
            p.location,
            providerLink(p),
          ])}
        />
      </Card>
    </>
  );
}
