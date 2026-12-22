import {
  Activity,
  ArrowRight,
  Banknote,
  CalendarDays,
  CalendarPlus,
  Check,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileCheck2,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Star,
  Stethoscope,
} from "lucide-react";
import { useState } from "react";
import { usePortal } from "@/lib/workspace";
import { shortDate, save } from "@/lib/api";
import { needsPriceCheck } from "@/lib/portal-rules";
import { money, exportCsv, sameDay } from "@/lib/format";
import { canPerformScan, nextOrderStatus } from "@/lib/portal-rules";
import { ScanRequests } from "@/components/ScanRequests";
import { MiniBars } from "@/components/MiniBars";
import {
  ActionDots,
  DataTable,
  PageHeader,
  StatCard,
  Badge,
  SectionHead,
} from "@/components/shared";

export function Dashboard() {
  const {
    appointments,
    orders,
    services,
    transactions,
    navigate: onNavigate,
    onDialog,
    role,
    owner,
    center,
  } = usePortal();
  const todayAppointments = appointments.filter(
    (i) => sameDay(i.date, new Date()) && !["Cancelled", "No-show"].includes(i.status),
  );
  const checkedIn = todayAppointments.filter((i) => i.status === "Checked in").length;
  const activeOrders = orders.filter((i) => !["Completed", "Cancelled"].includes(i.status)).length;
  const pendingResults = orders.filter(
    (i) => i.status === "Processing" && !i.resultUploaded,
  ).length;
  const payout = transactions
    .filter((i) => i.status === "Paid")
    .reduce((sum, i) => sum + i.amount, 0);
  const date = new Date().toLocaleDateString("en-NG", {
    dateStyle: "full",
    timeZone: "Africa/Lagos",
  });
  const canBook = role !== "Imaging Staff",
    canScan = role !== "Front Desk";
  const upcoming = appointments
    .filter(
      (item) =>
        new Date(item.date).getTime() >= Date.now() &&
        ["Confirmed", "Rescheduled"].includes(item.status),
    )
    .slice(0, 4);
  return (
    <>
      <PageHeader
        title={center.clinics.practitioner_name}
        subtitle="Here's what's happening at your imaging center today."
        eyebrow={date.toUpperCase()}
      >
        {canBook && (
          <button className="btn btn-secondary" onClick={() => onDialog({ kind: "checkin" })}>
            <ClipboardCheck size={15} /> Check in patient
          </button>
        )}
        {canScan && (
          <button className="btn btn-primary" onClick={() => onNavigate("Imaging Orders")}>
            <ClipboardList size={15} /> View orders
          </button>
        )}
      </PageHeader>
      {canBook && <ScanRequests summary />}
      <div className="metrics-grid">
        <StatCard
          title="Today's appointments"
          value={todayAppointments.length}
          note="scans scheduled"
          icon={CalendarDays}
          trend={`${checkedIn} checked in`}
        />
        <StatCard
          title="Patients checked in"
          value={checkedIn}
          note="of today's appointments"
          icon={ClipboardCheck}
        />
        {canScan && (
          <StatCard
            title="Orders in progress"
            value={activeOrders}
            note="active imaging orders"
            icon={Activity}
          />
        )}
        {canScan && (
          <StatCard
            title="Results to upload"
            value={pendingResults}
            note="orders need attention"
            icon={FileCheck2}
          />
        )}
        {owner && (
          <StatCard
            title="Upcoming payouts"
            value={money(payout)}
            note="paid, awaiting settlement"
            icon={Banknote}
          />
        )}
      </div>
      <div className="dashboard-grid">
        <section className="card card-pad">
          <SectionHead
            title="Today's appointments"
            meta={`${todayAppointments.length} scans`}
            action={
              <button
                className="text-link"
                onClick={() => onNavigate(canBook ? "Appointments" : "Schedule & Availability")}
              >
                View all <ArrowRight size={12} className="inline" />
              </button>
            }
          />
          <DataTable headers={["PATIENT", "IMAGING SERVICE", "TIME", "LOCATION", "STATUS", ""]}>
            {todayAppointments.slice(0, 5).map((item) => (
              <tr key={item.id}>
                <td>
                  <span className="patient-name">{item.patient}</span>
                  <div className="table-secondary">{item.id.slice(0, 8)}</div>
                </td>
                <td>{item.service}</td>
                <td>{item.time}</td>
                <td>{item.location}</td>
                <td>
                  <Badge>{item.status}</Badge>
                </td>
                <td>
                  <ActionDots onClick={() => onDialog({ kind: "appointment", id: item.id })} />
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
        <section className="card card-pad">
          <SectionHead title="Weekly scan volume" meta="Appointments and imaging orders" />
          <MiniBars />
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="card card-pad">
          <SectionHead
            title="Upcoming appointments"
            meta="Next scheduled patients"
            action={
              <button
                className="text-link"
                onClick={() => onNavigate(canBook ? "Appointments" : "Schedule & Availability")}
              >
                Calendar <ArrowRight size={12} className="inline" />
              </button>
            }
          />
          {upcoming.map((item) => (
            <div className="task-row" key={item.id}>
              <div className="workspace-mark">
                <CalendarDays size={14} />
              </div>
              <div className="task-text">
                <div className="flex items-center justify-between gap-3">
                  <span className="task-title">{item.patient}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {sameDay(item.date, new Date())
                      ? `Today, ${item.time}`
                      : `${shortDate(item.date)}, ${item.time}`}
                  </span>
                </div>
                <div className="task-copy">
                  {item.service} · {item.location}
                </div>
              </div>
              <button
                className="text-link"
                onClick={() => onDialog({ kind: "appointment", id: item.id })}
              >
                Details
              </button>
            </div>
          ))}
        </section>
        <section className="card card-pad">
          <SectionHead title="Pending operational tasks" meta="Items that need your attention" />
          <div className="task-list">
            {canScan && (
              <button
                className="task-row w-full border-0 bg-transparent text-left"
                onClick={() => onNavigate("Imaging Orders")}
              >
                <span className="task-icon">
                  <FileCheck2 size={14} />
                </span>
                <span className="task-text">
                  <span className="task-title">Upload imaging results</span>
                  <span className="task-copy">{pendingResults} orders are waiting for results</span>
                </span>
                <ArrowRight size={14} className="text-muted-foreground" />
              </button>
            )}
            {owner && (
              <button
                className="task-row w-full border-0 bg-transparent text-left"
                onClick={() => onNavigate("Services & Pricing")}
              >
                <span className="task-icon">
                  <Banknote size={14} />
                </span>
                <span className="task-text">
                  <span className="task-title">Confirm service pricing</span>
                  <span className="task-copy">
                    {services.filter((item) => needsPriceCheck(item)).length} prices need a quick
                    review
                  </span>
                </span>
                <ArrowRight size={14} className="text-muted-foreground" />
              </button>
            )}
            <button
              className="task-row w-full border-0 bg-transparent text-left"
              onClick={() => onNavigate("Schedule & Availability")}
            >
              <span className="task-icon">
                <CalendarPlus size={14} />
              </span>
              <span className="task-text">
                <span className="task-title">Review next week's availability</span>
                <span className="task-copy">Check the center schedule and blocked dates</span>
              </span>
              <ArrowRight size={14} className="text-muted-foreground" />
            </button>
          </div>
        </section>
      </div>
      {canScan && (
        <section className="card card-pad">
          <SectionHead
            title="Recent imaging orders"
            meta="Latest diagnostic activity"
            action={
              <button className="text-link" onClick={() => onNavigate("Imaging Orders")}>
                All orders <ArrowRight size={12} className="inline" />
              </button>
            }
          />
          <DataTable headers={["ORDER REF", "PATIENT", "SERVICE", "SCHEDULED", "STATUS", ""]}>
            {orders.slice(0, 4).map((item) => (
              <tr key={item.id}>
                <td className="font-semibold">{item.id.slice(0, 8)}</td>
                <td>{item.patient}</td>
                <td>{item.service}</td>
                <td>{item.scheduled}</td>
                <td>
                  <Badge>{item.status}</Badge>
                </td>
                <td>
                  <ActionDots onClick={() => onDialog({ kind: "order", id: item.id })} />
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      )}
    </>
  );
}
export function AppointmentsPage() {
  const {
    appointments,
    location,
    setLocation,
    locations,
    search,
    setSearch,
    onDialog,
    navigate: onNavigate,
  } = usePortal();
  const [activeTab, setActiveTab] = useState("Today");
  const tabs = ["Today", "Upcoming", "Past", "Cancelled"];
  const filtered = appointments.filter((item) => {
    const matchesTab =
      activeTab === "Today"
        ? sameDay(item.date, new Date())
        : activeTab === "Upcoming"
          ? new Date(item.date).getTime() > Date.now() && item.status !== "Cancelled"
          : activeTab === "Past"
            ? new Date(item.date).getTime() < Date.now() && item.status !== "Cancelled"
            : item.status === "Cancelled";
    return (
      matchesTab &&
      (location === "All locations" || item.location === location) &&
      `${item.patient} ${item.code} ${item.id} ${item.service}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle="Manage scan bookings, patient arrivals and attendance."
      >
        <button
          className="btn btn-secondary"
          disabled={!filtered.length}
          onClick={() => exportCsv("appointments.csv", filtered)}
        >
          <Download size={15} /> Export list
        </button>
        <button className="btn btn-primary" onClick={() => onDialog({ kind: "booking" })}>
          New appointment
        </button>
        <button className="btn btn-primary" onClick={() => onDialog({ kind: "checkin" })}>
          <ClipboardCheck size={15} /> Check in patient
        </button>
      </PageHeader>
      <ScanRequests />
      <section className="card card-pad">
        <div className="tabs-row">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={`tab-button ${activeTab === tab ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
              <span className="ml-1.5 text-muted-foreground">
                {
                  appointments.filter((item) =>
                    tab === "Today"
                      ? sameDay(item.date, new Date())
                      : tab === "Upcoming"
                        ? new Date(item.date).getTime() > Date.now() && item.status !== "Cancelled"
                        : tab === "Past"
                          ? new Date(item.date).getTime() < Date.now() &&
                            item.status !== "Cancelled"
                          : item.status === "Cancelled",
                  ).length
                }
              </span>
            </button>
          ))}
        </div>
        <div className="toolbar-row">
          <div className="filter-row">
            <div className="topbar-search w-auto">
              <Search size={14} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search patient or booking code"
                aria-label="Search appointments"
              />
            </div>
            <select
              className="select-field"
              aria-label="Filter by location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            >
              <option>All locations</option>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>
        <DataTable
          headers={[
            "BOOKING REF",
            "PATIENT",
            "IMAGING SERVICE",
            "DATE & TIME",
            "LOCATION",
            "PAYMENT",
            "HMO",
            "STATUS",
            "",
          ]}
        >
          {filtered.map((item) => (
            <tr key={item.id} onDoubleClick={() => onDialog({ kind: "appointment", id: item.id })}>
              <td>
                <button
                  className="text-link p-0"
                  onClick={() => onDialog({ kind: "appointment", id: item.id })}
                >
                  {item.id.slice(0, 8)}
                </button>
                <div className="table-secondary">Pass {item.code}</div>
              </td>
              <td>
                <span className="patient-name">{item.patient}</span>
              </td>
              <td>{item.service}</td>
              <td>
                {shortDate(item.date)}
                <div className="table-secondary">{item.time}</div>
              </td>
              <td>{item.location}</td>
              <td>
                <Badge>{item.payment}</Badge>
                <div className="table-secondary">
                  {item.eligibility || "Eligibility unconfirmed"}
                </div>
              </td>
              <td>
                {item.hmo === "—" ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <Badge>{item.hmo}</Badge>
                )}
              </td>
              <td>
                <Badge>{item.status}</Badge>
                <div className="table-secondary">Intent · {item.intent || "Unknown"}</div>
              </td>
              <td>
                <ActionDots onClick={() => onDialog({ kind: "appointment", id: item.id })} />
              </td>
            </tr>
          ))}
        </DataTable>
        <div className="mt-4 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Showing {filtered.length} appointments</span>
        </div>
      </section>
      <div className="mt-4 flex gap-2">
        <button className="btn btn-soft" onClick={() => onNavigate("Schedule & Availability")}>
          <CalendarDays size={14} /> Manage availability
        </button>
        <span className="text-[10px] text-muted-foreground self-center">
          Instant-booked scan appointments are already confirmed.
        </span>
      </div>
    </>
  );
}
export function OrdersPage() {
  const {
    orders,
    appointments,
    location,
    setLocation,
    locations,
    search,
    setSearch,
    onDialog,
    advance: onStatus,
    busy,
  } = usePortal();
  const [activeTab, setActiveTab] = useState("All orders");
  const tabs = [
    "All orders",
    "New orders",
    "Accepted",
    "In progress",
    "Awaiting results",
    "Completed",
    "Cancelled",
  ];
  const filtered = orders.filter((order) => {
    const matches =
      activeTab === "All orders" || activeTab === "New orders"
        ? activeTab === "All orders" || order.status === "New"
        : activeTab === "In progress"
          ? ["Scan performed", "Processing"].includes(order.status)
          : activeTab === "Awaiting results"
            ? order.status === "Result ready" ||
              (["Scan performed", "Processing"].includes(order.status) && !order.resultUploaded)
            : order.status === activeTab;
    return (
      (location === "All locations" || location === order.location) &&
      matches &&
      `${order.id} ${order.patient} ${order.service} ${order.appointmentId}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  const nextAction: Record<string, string> = {
    New: "Accept",
    Accepted: "Scan performed",
    "Scan performed": "Start processing",
    "Result ready": "Complete",
  };
  return (
    <>
      <PageHeader
        title="Imaging orders"
        subtitle="Track each scan from booking through result completion."
      >
        <button
          className="btn btn-secondary"
          disabled={!filtered.length}
          onClick={() =>
            exportCsv(
              "orders.csv",
              filtered.map(({ id, patient, service, location, scheduled, status }) => ({
                id,
                patient,
                service,
                location,
                scheduled,
                status,
              })),
            )
          }
        >
          <Download size={15} /> Export orders
        </button>
        <button className="btn btn-primary" onClick={() => setActiveTab("Awaiting results")}>
          <FileCheck2 size={15} /> Results queue
        </button>
      </PageHeader>
      <div className="info-banner">
        <strong>Imaging order workflow:</strong> Placed → Accepted → Scan performed → Processing →
        Result ready → Completed. Completing an online order releases its PDF to the patient.
      </div>
      <section className="card card-pad">
        <div className="tabs-row">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={`tab-button ${activeTab === tab ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="toolbar-row">
          <div className="filter-row">
            <div className="topbar-search w-auto">
              <Search size={14} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search patient, order or booking"
                aria-label="Search imaging orders"
              />
            </div>
            <select
              className="select-field"
              aria-label="Order location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option>All locations</option>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <span className="text-[10px] text-muted-foreground">{filtered.length} records</span>
        </div>
        <DataTable
          headers={[
            "ORDER REF",
            "BOOKING",
            "PATIENT",
            "IMAGING SERVICE",
            "SCHEDULED SCAN",
            "LOCATION",
            "ORDER STATUS",
            "TURNAROUND",
            "ACTIONS",
          ]}
        >
          {filtered.map((order) => {
            const booking = appointments.find((item) => item.id === order.appointmentId);
            const next = nextOrderStatus(order.status);
            const waiting = order.status === "Accepted" && !canPerformScan(booking?.status);
            return (
              <tr key={order.id}>
                <td>
                  <button
                    className="text-link p-0"
                    onClick={() => onDialog({ kind: "order", id: order.id })}
                  >
                    {order.id.slice(0, 8)}
                  </button>
                </td>
                <td>{order.appointmentId.slice(0, 8)}</td>
                <td>
                  <span className="patient-name">{order.patient}</span>
                </td>
                <td>{order.service}</td>
                <td>{order.scheduled}</td>
                <td>{order.location}</td>
                <td>
                  <Badge>{order.status}</Badge>
                </td>
                <td>{order.turnaround}</td>
                <td>
                  <div className="flex items-center gap-1">
                    {next && nextAction[order.status] && (
                      <button
                        className="text-link"
                        disabled={busy || waiting}
                        onClick={() => onStatus(order.id, next)}
                      >
                        {nextAction[order.status]}
                      </button>
                    )}
                    {order.status === "Processing" && !order.resultUploaded && (
                      <button
                        className="icon-button"
                        title="Upload result"
                        aria-label="Upload result"
                        onClick={() => onDialog({ kind: "result", id: order.id })}
                      >
                        <ImagePlus size={14} />
                      </button>
                    )}
                    <ActionDots onClick={() => onDialog({ kind: "order", id: order.id })} />
                  </div>
                  {waiting && <span className="table-secondary">Awaiting check-in</span>}
                  {booking?.status === "Cancelled" && (
                    <span className="table-secondary">Linked booking cancelled</span>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>
    </>
  );
}
export function ServicesPage() {
  const {
    services,
    location,
    setLocation,
    locations,
    search,
    setSearch,
    onDialog,
    owner: canManage,
    run,
  } = usePortal();
  const [filter, setFilter] = useState("All categories");
  const onConfirm = (id: string) =>
    run(() => save("imaging_services", "id", id, { confirmed: true }), "Price confirmed");
  const onToggle = (id: string) =>
    run(
      () =>
        save("imaging_services", "id", id, { active: !services.find((i) => i.id === id)?.active }),
      "Service updated",
    );
  const filtered = services.filter(
    (service) =>
      (location === "All locations" || location === service.location) &&
      (filter === "All categories" || service.category === filter) &&
      `${service.name} ${service.category} ${service.location}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Services & pricing"
        subtitle="Maintain your imaging catalogue and location-specific scan prices."
      >
        {canManage && (
          <button className="btn btn-primary" onClick={() => onDialog({ kind: "service" })}>
            <Plus size={15} /> Add service
          </button>
        )}
      </PageHeader>
      <div className="metrics-grid" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        <StatCard
          title="Active services"
          value={services.filter((item) => item.active).length}
          note="in the catalogue"
          icon={Stethoscope}
        />
        <StatCard
          title="Price confirmations due"
          value={services.filter((item) => needsPriceCheck(item)).length}
          note="review these prices"
          icon={Banknote}
        />
        <StatCard
          title="Request to Book"
          value={services.filter((item) => item.booking_mode === "request").length}
          note="services requiring a reply"
          icon={CalendarPlus}
        />
      </div>
      {services.some((item) => needsPriceCheck(item)) && (
        <div className="warning-banner flex items-center justify-between gap-3">
          <span>
            <strong>Price confirmation reminder.</strong>{" "}
            {services.filter((item) => needsPriceCheck(item)).length} listed services need a pricing
            check.
          </span>
          <button className="text-link" onClick={() => setFilter("All categories")}>
            Review
          </button>
        </div>
      )}
      <section className="card card-pad">
        <div className="toolbar-row">
          <div className="filter-row">
            <div className="topbar-search w-auto">
              <Search size={14} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search imaging services"
                aria-label="Search services"
              />
            </div>
            <select
              className="select-field"
              aria-label="Filter service category"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              {["All categories", ...new Set(services.map((s) => s.category))].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              className="select-field"
              aria-label="Filter service location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option>All locations</option>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <span className="text-[10px] text-muted-foreground">{filtered.length} services</span>
        </div>
        <DataTable
          headers={[
            "SERVICE",
            "CATEGORY",
            "LOCATION",
            "PRICE",
            "DURATION",
            "RESULT TURNAROUND",
            "BOOKING",
            "STATUS",
            "",
          ]}
        >
          {filtered.map((service) => (
            <tr key={service.id}>
              <td>
                <span className="patient-name">{service.name}</span>
                <div className="table-secondary">{service.id.slice(0, 8)}</div>
              </td>
              <td>{service.category}</td>
              <td>{service.location}</td>
              <td className="font-semibold">
                {money(service.price)}
                <div className="table-secondary">
                  {service.price_type} {service.updated_at && " · " + shortDate(service.updated_at)}
                </div>
                {service.confirmed && needsPriceCheck(service) && (
                  <button className="text-link" onClick={() => onConfirm(service.id)}>
                    Reconfirm price
                  </button>
                )}
                {needsPriceCheck(service) && (
                  <span className="ml-2 text-status-amber" title="Price confirmation due">
                    •
                  </span>
                )}
              </td>
              <td>{service.duration} min</td>
              <td>{service.turnaround}</td>
              <td>
                <Badge>{service.booking_mode === "request" ? "Request to Book" : "Instant"}</Badge>
              </td>
              <td>
                <Badge>{service.active ? "Active" : "Paused"}</Badge>
              </td>
              <td>
                <div className="flex items-center gap-1">
                  <button
                    className="icon-button"
                    aria-label={`Edit ${service.name}`}
                    title="Edit service"
                    disabled={!canManage}
                    onClick={() => onDialog({ kind: "service", id: service.id })}
                  >
                    <Pencil size={13} />
                  </button>
                  {!service.confirmed && (
                    <button className="text-link" onClick={() => onConfirm(service.id)}>
                      Confirm
                    </button>
                  )}
                  <button
                    className="text-link"
                    disabled={!canManage}
                    onClick={() => onToggle(service.id)}
                  >
                    {service.active ? "Pause" : "Activate"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
        <div className="mt-4 text-[10px] text-muted-foreground">
          Prices are saved with each new booking. Changes apply to future bookings.
        </div>
      </section>
    </>
  );
}
