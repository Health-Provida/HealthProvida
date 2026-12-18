import { useWorkspace } from "./data";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { formatDate, labels, reference, stats, type Booking } from "./data";
import {
  Back,
  Badge,
  Card,
  Fields,
  Filter,
  Heading,
  Metrics,
  Missing,
  Notice,
  SearchBox,
  Table,
} from "./ui";
const source = "HealthProvida Concierge";
const disclaimer =
  "Eligibility verification does not authorise treatment or guarantee coverage for a specific service.";

export function Bookings({ eligibility }: { eligibility: boolean }) {
  const { data } = useWorkspace();
  const [search, find] = useState("");
  const [provider, choose] = useState("");
  const [plan, setPlan] = useState("");
  const [status, setStatus] = useState("");
  const heading = eligibility ? "Eligibility" : "Member bookings";
  const statuses: (keyof typeof labels)[] = eligibility
    ? ["verified", "pending", "not_verified"]
    : ["pending", "confirmed", "attended", "cancelled", "no_show"];
  const filtered = data.bookings.filter(
    (b) =>
      (!provider || String(b.provider) === provider) &&
      (!plan || b.plan === plan) &&
      (!status || b[eligibility ? "outcome" : "status"] === status) &&
      [reference(b.id), b.member].some((v) =>
        v.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );
  const summary = stats(filtered, []);
  const headers = eligibility
    ? [
        "Masked member",
        "HMO plan",
        "Booking",
        "Verification",
        "Source",
        "Last updated",
        "Action",
      ]
    : [
        "Booking ref",
        "Member ID",
        "HMO plan",
        "Provider",
        "Appointment",
        "Eligibility",
        "Attendance",
        "Action",
      ];
  function row(b: Booking) {
    const member = <code>{b.member}</code>,
      ref = (
        <Link className="link" to={"/bookings/" + b.id}>
          <code>{reference(b.id)}</code>
        </Link>
      );
    const name = data.plans.find((p) => p.code === b.plan)?.name;
    const badge = <Badge value={b.outcome} />;
    const action = (
      <Link
        className="link"
        to={(eligibility ? "/eligibility/" : "/bookings/") + b.id}
      >
        View details
      </Link>
    );
    return eligibility
      ? [
          member,
          name,
          ref,
          badge,
          source,
          formatDate(b.verified_at || b.requested_at, true),
          action,
        ]
      : [
          ref,
          member,
          name,
          data.providers.find((p) => p.id === b.provider)?.name,
          formatDate(b.day) + " · " + b.time + " WAT",
          badge,
          <Badge value={b.status} />,
          action,
        ];
  }
  return (
    <>
      <Heading
        title={heading}
        description={
          eligibility
            ? "Monitor verification outcomes recorded by the HealthProvida concierge team."
            : "Review member appointments, eligibility and attendance outcomes."
        }
      />
      {eligibility && (
        <Notice>
          HealthProvida Concierge verifies eligibility. Only the concierge team
          can change these outcomes.
        </Notice>
      )}
      <Metrics
        items={
          eligibility
            ? [
                ["Verified", summary.verified, "Confirmed by concierge"],
                ["Pending verification", summary.pending, "Awaiting review"],
                [
                  "Not verified",
                  summary.not_verified,
                  "Could not be confirmed",
                ],
              ]
            : [
                ["Total bookings", summary.total],
                ["Attended", summary.attended],
                ["Cancelled", summary.cancelled],
                ["No-show", summary.no_show],
              ]
        }
      />
      <Card>
        <div className="filters">
          <SearchBox
            placeholder="Booking ref or member ID"
            value={search}
            set={find}
          />
          {!eligibility && (
            <Filter
              all="All providers"
              value={provider}
              set={choose}
              options={data.providers.map((p) => [String(p.id), p.name])}
            />
          )}
          <Filter
            all="All plans"
            value={plan}
            set={setPlan}
            options={data.plans.map((p) => [p.code, p.name])}
          />
          <Filter
            all="All statuses"
            value={status}
            set={setStatus}
            options={statuses.map((k) => [k, labels[k]])}
          />
          <button
            className="plain link"
            onClick={() => {
              find("");
              setPlan("");
              choose("");
              setStatus("");
            }}
          >
            Clear filters
          </button>
        </div>
        <Table
          key={JSON.stringify([search, provider, plan, status])}
          headers={headers}
          rows={filtered.map(row)}
          empty="No matching records. Try another reporting period or clear your filters."
        />
      </Card>
    </>
  );
}

export function BookingDetails({ eligibility }: { eligibility: boolean }) {
  const { id } = useParams(),
    { data } = useWorkspace();
  const b = data.bookings.find((b) => b.id === id);
  const back = eligibility ? "/eligibility" : "/bookings";
  if (!b) return <Missing to={back} />;
  const provider = data.providers.find((p) => p.id === b.provider)!;
  const plan = data.plans.find((p) => p.code === b.plan)!;
  const planName = plan.name + " (" + plan.code + ")";
  const ref = reference(b.id),
    appointment = formatDate(b.day) + " · " + b.time + " WAT";
  const outcome = b.verified_at
    ? formatDate(b.verified_at, true)
    : "Awaiting concierge review";
  const events: [string, string][] = [
    ["Concierge verification requested", b.requested_at],
  ];
  if (b.verified_at)
    events.push(["Eligibility recorded · " + labels[b.outcome], b.verified_at]);
  if (!eligibility) {
    events.push(
      ["Booking created", b.created_at],
      ["Appointment updated · " + labels[b.status], b.updated_at],
    );
    if (b.checked_in_at) events.push(["Check-in recorded", b.checked_in_at]);
  }
  return (
    <>
      <Heading
        title={
          <>
            {eligibility ? b.member : ref}{" "}
            <Badge value={eligibility ? b.outcome : b.status} />
          </>
        }
        description={
          eligibility
            ? data.account.organisation + " · " + planName
            : provider.name + " · " + appointment
        }
      >
        <Back to={back}>
          {eligibility ? "Back to eligibility" : "Back to bookings"}
        </Back>
      </Heading>
      <Notice>
        {eligibility
          ? "HealthProvida Concierge manages verification. " + disclaimer
          : "This record shows consented booking information only. Clinical notes and diagnoses are private."}
      </Notice>
      <div className="split">
        <div className="stack">
          <Card title={eligibility ? "Verification record" : "Booking summary"}>
            <Fields
              items={
                eligibility
                  ? [
                      ["Masked member ID", b.member],
                      ["HMO organisation", data.account.organisation],
                      ["HMO plan", planName],
                      ["Verification source", source],
                      ["Requested", formatDate(b.requested_at, true)],
                      ["Completed", outcome],
                    ]
                  : [
                      ["Booking reference", ref],
                      ["Masked member ID", b.member],
                      [
                        "Provider",
                        <Link className="link" to={"/providers/" + provider.id}>
                          {provider.name}
                        </Link>,
                      ],
                      [
                        "HMO plan",
                        <Link className="link" to={"/plans/" + plan.code}>
                          {planName}
                        </Link>,
                      ],
                      ["Appointment", appointment],
                      ["Appointment status", <Badge value={b.status} />],
                    ]
              }
            />
          </Card>
          {!eligibility && (
            <Card title="Attendance information">
              <Fields
                items={[
                  ["Attendance", <Badge value={b.status} />],
                  [
                    "Recorded check-in",
                    b.checked_in_at && formatDate(b.checked_in_at, true),
                  ],
                  [
                    "Waiting time",
                    b.wait_minutes === null ? null : b.wait_minutes + " min",
                  ],
                ]}
              />
            </Card>
          )}
          <Card
            title={
              eligibility ? "Verification timeline" : "Appointment activity"
            }
          >
            <ol className="timeline">
              {events
                .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
                .map(([event, date]) => (
                  <li key={event}>
                    {event}
                    <small>{formatDate(date, true)}</small>
                  </li>
                ))}
            </ol>
          </Card>
        </div>
        <div className="stack">
          {eligibility ? (
            <Card title="Associated booking">
              <p>
                {provider.name} · {appointment}
              </p>
              <Link className="button primary" to={"/bookings/" + id}>
                View {ref}
              </Link>
            </Card>
          ) : (
            <Card title="Eligibility" action={<Badge value={b.outcome} />}>
              <p>{source}</p>
              <p>{outcome}</p>
              <Link className="button primary" to={"/eligibility/" + id}>
                View eligibility details
              </Link>
            </Card>
          )}
          <Card title="Coverage information">
            <p>
              {plan.summary || "Detailed coverage information is unavailable."}
            </p>
            <p>{disclaimer}</p>
            <Link className="link" to={"/plans/" + plan.code}>
              View plan
            </Link>
          </Card>
        </div>
      </div>
    </>
  );
}
