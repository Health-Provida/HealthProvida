import { fundingLabel } from "@/lib/portal-rules";
import { OwnerTools } from "../components/OwnerTools";
import { invoke } from "../lib/access";
import { useState } from "react";
import {
  Banknote,
  CalendarDays,
  Check,
  ClipboardList,
  Download,
  Star,
  Wallet,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { usePortal } from "@/lib/workspace";
import { Badge, PageHeader, SectionHead, StatCard, DataTable } from "@/components/shared";
import { MiniBars } from "@/components/MiniBars";
import { check, db, day, shortDate, save, insert, upload, download, type Center } from "@/lib/api";
import { money, exportCsv } from "@/lib/format";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function SchedulePage() {
  const {
    center,
    owner,
    appointments,
    blocks,
    onDialog,
    run,
    busy,
    role,
    locations,
    location,
    setLocation,
  } = usePortal();
  const [date, setDate] = useState(day());
  const id = center.clinic_id;
  const current = new Date(date + "T12:00:00Z");
  const move = (offset: number) => setDate(day(new Date(current.getTime() + offset * 86400000)));
  const schedule = appointments.filter(
    (a) =>
      day(a.date) === date &&
      a.status !== "Cancelled" &&
      (location === "All locations" || a.location === location),
  );
  const branch = location === "All locations" ? "" : location;
  const config = center.locations?.[branch];
  const affected = schedule.filter((a) => a.status !== "No-show");
  const block = blocks.find((b) => b.day === date && (!b.location || b.location === branch));
  const update = (values: object) =>
    run(() => save("imaging_centers", "clinic_id", id, values), "Availability updated");
  return (
    <>
      <PageHeader
        title="Schedule & availability"
        subtitle="Manage scan bookings and operating hours in West Africa Time."
      >
        {role !== "Imaging Staff" && (
          <button className="btn btn-primary" onClick={() => onDialog({ kind: "booking" })}>
            New appointment
          </button>
        )}
      </PageHeader>
      <div className="dashboard-grid">
        <section className="card card-pad">
          <div className="toolbar-row">
            <div className="filter-row">
              <button className="icon-button" aria-label="Previous day" onClick={() => move(-1)}>
                <ChevronLeft size={14} />
              </button>
              <input
                className="field"
                aria-label="Schedule date"
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value) setDate(e.target.value);
                }}
              />
              <button className="icon-button" aria-label="Next day" onClick={() => move(1)}>
                <ChevronRight size={14} />
              </button>
            </div>
            <select
              className="select-field"
              aria-label="Schedule location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option>All locations</option>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <SectionHead
            title={current.toLocaleDateString("en-NG", {
              dateStyle: "full",
              timeZone: "Africa/Lagos",
            })}
            meta={schedule.length + " scheduled scans"}
          />
          {block && (
            <div className="warning-banner">
              Blocked for new bookings · {block.reason}{" "}
              {owner && (
                <button
                  className="text-link"
                  onClick={() =>
                    run(
                      () =>
                        check(
                          db()
                            .from("imaging_blockouts")
                            .delete()
                            .eq("id", block.id)
                            .select()
                            .single(),
                        ),
                      "Block removed",
                    )
                  }
                >
                  Remove
                </button>
              )}
            </div>
          )}
          {schedule.map((a) => (
            <button
              className="task-row w-full text-left"
              key={a.id}
              onClick={() => onDialog({ kind: "appointment", id: a.id })}
            >
              <strong className="text-brand-green text-xs">{a.time}</strong>
              <div className="task-text">
                <div className="task-title">
                  {a.patient} · {a.service}
                </div>
                <div className="task-copy">{a.location}</div>
              </div>
              <Badge>{a.status}</Badge>
            </button>
          ))}
          {!schedule.length && <div className="empty-state">No bookings for this date.</div>}
          {owner && !block && date >= day() && (
            <form
              className="filter-row mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void run(
                  () =>
                    insert("imaging_blockouts", {
                      clinic_id: id,
                      day: date,
                      location: branch,
                      reason: form.get("reason"),
                    }),
                  "Date blocked for new bookings",
                );
              }}
            >
              <input
                className="field"
                name="reason"
                aria-label="Block-out reason"
                required
                placeholder="Reason for closure"
              />
              {!!affected.length && (
                <p className="warning-banner">
                  {affected.length} bookings above overlap this block. Resolve them before closing.
                </p>
              )}
              <button className="btn btn-secondary" disabled={busy || !!affected.length}>
                Block day · {location}
              </button>
            </form>
          )}
        </section>
        <div className="flex flex-col gap-3">
          {owner && (
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => update({ confirmed_at: new Date().toISOString() })}
            >
              No changes · Confirm availability
            </button>
          )}
          <section className="card card-pad">
            <SectionHead
              title="Imaging bookings"
              meta={center.paused ? "Paused" : "Open during configured hours"}
              action={
                owner && (
                  <button
                    className="btn btn-soft"
                    disabled={busy}
                    onClick={() => update({ paused: !center.paused })}
                  >
                    {center.paused ? "Resume" : "Pause"}
                  </button>
                )
              }
            />
          </section>
          <section className="card card-pad">
            <SectionHead
              title="Weekly availability"
              meta={
                center.confirmed_at
                  ? "Last confirmed " + shortDate(center.confirmed_at)
                  : "Set opening and closing times for each working day."
              }
            />
            <form
              key={String(center.confirmed_at) + location}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const hours: Center["hours"] = {};
                days.forEach((_, i) => {
                  const open = String(data.get("open" + i) || ""),
                    close = String(data.get("close" + i) || "");
                  if (open || close) hours[i + 1] = { open, close };
                });
                void run(() => {
                  if (Object.values(hours).some((h) => !h.open || !h.close || h.open >= h.close))
                    throw new Error(
                      "Choose a valid start and end time or leave both blank for closed days.",
                    );
                  return save("imaging_centers", "clinic_id", id, {
                    ...(branch
                      ? {
                          locations: {
                            ...center.locations,
                            [branch]: {
                              hours,
                              capacity: Number(data.get("capacity")),
                              notice: Number(data.get("notice")),
                              buffer: Number(data.get("buffer")),
                            },
                          },
                        }
                      : { hours }),
                    schedule_time: data.get("summary"),
                    confirmed_at: new Date().toISOString(),
                  });
                }, "Operating hours saved");
              }}
            >
              {owner && (
                <div className="grid gap-3 my-4">
                  <label className="form-field">
                    Daily email schedule (WAT)
                    <input
                      className="field"
                      type="time"
                      name="summary"
                      required
                      defaultValue={center.schedule_time ?? "07:00"}
                    />
                  </label>
                  {branch ? (
                    <>
                      {(
                        [
                          ["capacity", "Concurrent scans", 1, 100],
                          ["buffer", "Buffer (minutes)", 0, 720],
                          ["notice", "Minimum notice (minutes)", 0, 43200],
                        ] as const
                      ).map(([name, label, min, max]) => (
                        <label className="form-field" key={name}>
                          {label}
                          <input
                            className="field"
                            required
                            type="number"
                            name={name}
                            min={min}
                            max={max}
                            defaultValue={config?.[name] ?? min}
                          />
                        </label>
                      ))}
                    </>
                  ) : (
                    <p>
                      Choose a location to set its capacity, buffer and minimum notice. These hours
                      apply to locations without overrides.
                    </p>
                  )}
                </div>
              )}
              {days.map((name, i) => (
                <div
                  className="flex flex-wrap items-center justify-between border-b border-border py-2 text-[11px]"
                  key={name}
                >
                  <span>{name}</span>
                  <div className="flex gap-1">
                    {(["open", "close"] as const).map((k) => (
                      <input
                        className="select-field"
                        type="time"
                        key={k}
                        name={k + i}
                        disabled={!owner}
                        aria-label={name + " " + k}
                        defaultValue={(config?.hours ?? center.hours)[i + 1]?.[k]}
                      />
                    ))}
                  </div>
                </div>
              ))}
              {owner && (
                <button className="btn btn-primary mt-4 w-full" disabled={busy}>
                  <Check size={14} />
                  Confirm operating hours
                </button>
              )}
            </form>
          </section>
        </div>
      </div>
    </>
  );
}

export function PaymentsPage() {
  const { transactions: payments, appointments } = usePortal();
  const byId = new Map(appointments.map((a) => [a.id, a]));
  const transactions = payments.map((t) => {
    const booking = byId.get(t.appointment_id);
    return { ...t, code: booking?.code, funding: fundingLabel(booking) };
  });
  const [funding, filterFunding] = useState("");
  const sources = [...new Set(transactions.map((t) => t.funding))].sort();
  const visible = transactions.filter((t) => !funding || t.funding === funding);
  const [tab, setTab] = useState("Transactions");
  const sum = (s: string) =>
    money(
      visible
        .filter((t) => t.status === s)
        .reduce(
          (total, t) =>
            total + Number(s === "Refund pending" ? (t.refund_amount ?? t.amount) : t.amount),
          0,
        ),
    );
  const filtered = visible.filter(
    (t) =>
      tab === "Transactions" ||
      (tab === "Refunds" ? t.status.startsWith("Refund") : t.status === "Settled"),
  );
  return (
    <>
      <PageHeader
        title="Payments & payouts"
        subtitle="Payment records received for imaging appointments."
      >
        <select
          className="select-field"
          aria-label="Funding source"
          value={funding}
          onChange={(event) => filterFunding(event.target.value)}
        >
          <option value="">All funding sources</option>
          {sources.map((source) => (
            <option key={source}>{source}</option>
          ))}
        </select>
        <button
          className="btn btn-secondary"
          disabled={!filtered.length}
          onClick={() => exportCsv("transactions.csv", filtered)}
        >
          <Download size={14} /> Export CSV
        </button>
      </PageHeader>
      <div className="simple-grid">
        <StatCard title="Settled" value={sum("Settled")} note="Paid out" icon={Wallet} />
        <StatCard
          title="Pending settlement"
          value={sum("Paid")}
          note="Payments received"
          icon={Banknote}
        />
        <StatCard
          title="Refunds pending"
          value={sum("Refund pending")}
          note="Awaiting processing"
          icon={Banknote}
        />
      </div>
      <section className="card card-pad mt-4">
        <div className="tabs-row">
          {["Transactions", "Payouts", "Refunds"].map((t) => (
            <button
              className={"tab-button " + (tab === t ? "is-active" : "")}
              key={t}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <DataTable
          headers={[
            "REFERENCE",
            "BOOKING",
            "FUNDING",
            "DATE",
            "AMOUNT",
            "FEES",
            "GATEWAY",
            "SETTLEMENT",
            "REFUND",
            "STATUS",
          ]}
        >
          {filtered.map((t) => (
            <tr key={t.id}>
              <td>{t.reference}</td>
              <td>{t.code ?? t.appointment_id.slice(0, 8)}</td>
              <td>{t.funding}</td>
              <td>{shortDate(t.created_at)}</td>
              <td>{money(t.amount)}</td>
              <td>{money(t.fees ?? 0)}</td>
              <td>{t.gateway_status ?? "—"}</td>
              <td>{t.scheduled_settlement ? shortDate(t.scheduled_settlement) : "Pending"}</td>
              <td>
                {t.refund_status ?? "—"} {t.refund_amount && money(t.refund_amount)}
              </td>
              <td>
                <Badge>{t.status}</Badge>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
      <OwnerTools view="finance" />
    </>
  );
}
export function PerformancePage() {
  const { appointments, orders, reviews, transactions } = usePortal();
  const attended = appointments.filter((i) => i.status === "Attended").length;
  const counted = attended + appointments.filter((i) => i.status === "No-show").length;
  const completed = orders.filter((i) => i.status === "Completed").length;
  const settled = transactions
    .filter((i) => i.status === "Settled")
    .reduce((a, t) => a + t.amount, 0);
  const rating = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : "—";
  return (
    <>
      <PageHeader title="Performance" subtitle="All-time activity across the center.">
        <button
          className="btn btn-secondary"
          onClick={() =>
            exportCsv("performance.csv", [
              { bookings: appointments.length, attended, counted, completed, settled, rating },
            ])
          }
        >
          Export report
        </button>
      </PageHeader>
      <OwnerTools view="growth" />
      <div className="metrics-grid">
        <StatCard
          title="Bookings"
          value={appointments.length}
          note="All appointments"
          icon={CalendarDays}
        />
        <StatCard
          title="Attendance"
          value={counted ? Math.round((100 * attended) / counted) + "%" : "—"}
          note={counted + " recorded outcomes"}
          icon={Check}
        />
        <StatCard title="Completed" value={completed} note="Imaging orders" icon={ClipboardList} />
        <StatCard title="Settled" value={money(settled)} note="Payments" icon={Wallet} />
        <StatCard title="Rating" value={rating} note={reviews.length + " reviews"} icon={Star} />
      </div>
      <section className="card card-pad">
        <SectionHead title="This week" meta="Bookings and orders by scheduled scan date" />
        <MiniBars />
      </section>
    </>
  );
}

export function ReviewsPage() {
  const { center, reviews, replies, run, busy } = usePortal();
  const [filter, setFilter] = useState("All reviews");
  const list = reviews.filter(
    (r) => filter === "All reviews" || !replies.some((i) => i.review_id === r.id),
  );
  return (
    <>
      <PageHeader title="Reviews" subtitle="Read patient feedback and record a center response.">
        <select
          className="select-field"
          aria-label="Response filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option>All reviews</option>
          <option>Needs response</option>
        </select>
      </PageHeader>
      <OwnerTools
        view="reviews"
        needsResponse={filter === "Needs response"}
        hasOtherReviews={list.length > 0}
      />
      {list.map((r) => {
        const previous = replies.find((i) => i.review_id === r.id);
        return (
          <section className="card card-pad mb-4" key={r.id}>
            <SectionHead title={r.author_name} meta={"★".repeat(r.rating) + " · " + r.status} />
            <p className="mb-3 text-xs">{r.review_text}</p>
            <form
              className="form-field"
              onSubmit={(e) => {
                e.preventDefault();
                const reply = String(new FormData(e.currentTarget).get("reply")).trim();
                void run(
                  () =>
                    insert("imaging_replies", {
                      clinic_id: center.clinic_id,
                      review_id: r.id,
                      reply,
                    }),
                  "Response saved",
                );
              }}
            >
              <textarea
                className="field"
                name="reply"
                required
                defaultValue={previous?.reply}
                readOnly={!!previous}
                placeholder="Write a response without patient details"
                aria-label="Review response"
              />
              <button className="btn btn-soft self-end" disabled={busy || !!previous}>
                Save response
              </button>
            </form>
          </section>
        );
      })}
    </>
  );
}

export function ProfilePage() {
  const { center, locations, run, busy } = usePortal();
  const fields = {
    practitioner_name: "Center name",
    phone: "Phone",
    email: "Email",
    address: "Address",
    description: "About the center",
  };
  return (
    <>
      <PageHeader
        title="Center profile"
        subtitle="These details are shared with your Health Provida clinic listing."
      />
      <div className="dashboard-grid">
        <form
          className="card card-pad grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            void run(
              () =>
                invoke("imaging-tools", {
                  action: "profile",
                  center: center.clinic_id,
                  changes: values,
                }),
              "Changes submitted for verification",
            );
          }}
        >
          {Object.entries(fields).map(([key, label]) => (
            <label key={key} className="form-field">
              {label}
              {key === "description" ? (
                <textarea
                  name={key}
                  className="field"
                  defaultValue={center.clinics.description ?? ""}
                />
              ) : (
                <input
                  required
                  type={key === "email" ? "email" : "text"}
                  name={key}
                  className="field"
                  defaultValue={center.clinics[key as keyof typeof fields] ?? ""}
                />
              )}
            </label>
          ))}
          <button className="btn btn-primary" disabled={busy}>
            Submit changes for review
          </button>
        </form>
        <section className="card card-pad">
          <SectionHead
            title="Service locations"
            meta="Locations come from your imaging catalogue."
          />
          <OwnerTools view="poster" />
          {locations.map((l) => (
            <div className="task-row" key={l}>
              {l}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export function VerificationPage() {
  const { center, documents, busy, run } = usePortal();
  return (
    <>
      <PageHeader
        title="Verification"
        subtitle="Review your imaging center’s listing and private documents."
      >
        <Badge>{center.lifecycle ?? center.clinics.verification}</Badge>
      </PageHeader>
      <section className="card card-pad mb-4">
        <SectionHead
          title="Directory verification"
          meta="Only centers with a current approval can accept new bookings."
        />
        {center.lifecycle === "Verified" &&
        center.expires_at &&
        Date.parse(center.expires_at) > Date.now() ? (
          <>
            <p>
              {center.regulator} · {center.licence}
            </p>
            <p>
              Verified{" "}
              {center.verified_at ? new Date(center.verified_at).toLocaleDateString("en-NG") : "—"}{" "}
              · Expires{" "}
              {new Date(center.expires_at).toLocaleDateString("en-NG", {
                timeZone: "Africa/Lagos",
              })}
            </p>
            <p className="mt-3">
              Welcome to Health Provida. Confirm your service prices, opening hours and team
              assignments. Print the QR poster from your profile to share your booking page.
            </p>
          </>
        ) : (
          <p className="warning-banner">
            Listing hidden until verification is complete. Submit any requested evidence below.
          </p>
        )}
      </section>
      {center.clinics.verification_note && (
        <div className="info-banner">{center.clinics.verification_note}</div>
      )}
      <section className="card card-pad">
        <SectionHead title="Verification documents" meta="Private PDFs up to 10 MB each" />
        <form
          className="filter-row mb-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            if (
              await run(
                () =>
                  upload(
                    center.clinic_id,
                    data.get("pdf") as File,
                    undefined,
                    String(data.get("label")).trim(),
                  ),
                "Document submitted",
              )
            )
              form.reset();
          }}
        >
          <input
            className="field"
            name="label"
            placeholder="Document name"
            aria-label="Document name"
            required
          />
          <input
            className="field max-w-full"
            aria-label="Document PDF"
            type="file"
            name="pdf"
            required
            accept="application/pdf,.pdf"
          />
          <button className="btn btn-primary" disabled={busy}>
            Submit document
          </button>
        </form>
        <DataTable headers={["DOCUMENT", "SUBMITTED", "STATUS", ""]}>
          {documents.map((d) => (
            <tr key={d.id}>
              <td>{d.label}</td>
              <td>{shortDate(d.created_at)}</td>
              <td>
                <Badge>{d.status}</Badge>
              </td>
              <td>
                <button className="text-link" onClick={() => run(() => download(d.path, true))}>
                  Download
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
    </>
  );
}

export function TeamPage() {
  const { center, staff, email, run, busy, locations } = usePortal();
  return (
    <>
      <PageHeader
        title="Team & staff"
        subtitle="Manage access for verified Health Provida accounts."
      />
      <section className="card card-pad">
        <SectionHead
          title="Grant access"
          meta="Access starts immediately. Front desk staff handle bookings. Imaging staff handle orders and results."
        />
        <form
          className="filter-row mb-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            if (
              await run(
                () =>
                  check(
                    db().rpc("imaging_add_staff", {
                      center_id: center.clinic_id,
                      account_email: data.get("email"),
                      staff_role: data.get("role"),
                    }),
                  ),
                "Team access updated",
              )
            )
              form.reset();
          }}
        >
          <input
            className="field"
            required
            name="email"
            aria-label="Staff email"
            type="email"
            placeholder="Account email"
          />
          <select className="select-field" name="role" aria-label="Staff role">
            <option>Front Desk</option>
            <option>Imaging Staff</option>
          </select>
          <button className="btn btn-primary" disabled={busy}>
            Grant access
          </button>
        </form>
        <DataTable headers={["MEMBER", "ROLE", "STATUS", ""]}>
          <tr>
            <td>{email}</td>
            <td>Provider Owner</td>
            <td>
              <Badge>Active</Badge>
            </td>
            <td />
          </tr>
          {staff.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>
                {s.role}
                <select
                  className="field"
                  aria-label={"Location for " + s.name}
                  value={s.location ?? ""}
                  onChange={(e) => {
                    const location = e.target.value;
                    void run(
                      () => save("imaging_staff", "id", s.id, { location: location || null }),
                      "Location saved",
                    );
                  }}
                >
                  <option value="">No location access</option>
                  {locations.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </td>
              <td>
                <Badge>{s.active ? "Active" : "Inactive"}</Badge>
              </td>
              <td>
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => save("imaging_staff", "id", s.id, { active: !s.active }),
                      "Access updated",
                    )
                  }
                >
                  {s.active ? "Deactivate" : "Reactivate"}
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
    </>
  );
}
export function SettingsPage() {
  const { email, role, signOut, busy, run } = usePortal();
  return (
    <>
      <PageHeader title="Settings" subtitle="Your Health Provida account and security." />
      <div className="dashboard-grid">
        <section className="card card-pad">
          <SectionHead title={email} meta={role} />
          <button className="btn btn-secondary" onClick={signOut}>
            Sign out
          </button>
        </section>
        <form
          className="card card-pad"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            if (
              await run(async () => {
                const password = String(data.get("password"));
                if (password !== data.get("confirm")) throw new Error("Passwords do not match.");
                const { error } = await db().auth.updateUser({ password });
                if (error) throw new Error(error.message);
              }, "Password updated")
            )
              form.reset();
          }}
        >
          <SectionHead title="Change password" meta="Applies to all portals using this account." />
          <label className="form-field mb-3">
            New password
            <input
              className="field"
              autoComplete="new-password"
              type="password"
              name="password"
              required
              minLength={8}
            />
          </label>
          <label className="form-field mb-4">
            Confirm password
            <input
              className="field"
              autoComplete="new-password"
              type="password"
              name="confirm"
              required
              minLength={8}
            />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            Update password
          </button>
        </form>
      </div>
    </>
  );
}
export function SupportPage() {
  const { center, tickets, busy, run } = usePortal();
  return (
    <>
      <PageHeader
        title="Help & support"
        subtitle="Send a request to the Health Provida support team."
      />
      <div className="dashboard-grid">
        <section className="card card-pad">
          <SectionHead title="Support requests" />
          <DataTable headers={["SUBJECT", "CATEGORY", "CREATED", "STATUS"]}>
            {tickets.map((t) => (
              <tr key={t.id}>
                <td>{t.subject}</td>
                <td>{t.category}</td>
                <td>{shortDate(t.created_at)}</td>
                <td>
                  <Badge>{t.status}</Badge>
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
        <form
          className="card card-pad grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            if (
              await run(
                () =>
                  insert("imaging_tickets", {
                    clinic_id: center.clinic_id,
                    ...Object.fromEntries(data),
                  }),
                "Support request submitted",
              )
            )
              form.reset();
          }}
        >
          <SectionHead
            title="New request"
            meta="Keep patient names and clinical details out of your message."
          />
          <label className="form-field">
            Category
            <select name="category" className="select-field">
              {[
                "Booking issue",
                "Profile correction",
                "Imaging order",
                "Payment issue",
                "Safety concern",
                "Privacy concern",
                "Other",
              ].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Subject
            <input required className="field" name="subject" />
          </label>
          <label className="form-field">
            Description
            <textarea required className="field" name="description" />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            Submit request
          </button>
        </form>
      </div>
    </>
  );
}
