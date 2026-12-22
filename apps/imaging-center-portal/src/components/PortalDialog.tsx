import {
  ArrowRight,
  CalendarPlus,
  Check,
  ClipboardCheck,
  FileText,
  ImagePlus,
  Plus,
  Printer,
  X,
} from "lucide-react";

import { SlotChoices, ReferralReview } from "./ScanScheduling";
import { invoke } from "../lib/access";
import { readPass } from "../lib/pass";
import { useState } from "react";
import { toast } from "sonner";
import type { Workspace } from "@/lib/workspace";
import type { DialogState } from "@/lib/navigation";

import { canRecordAttendance, canPerformScan } from "@/lib/portal-rules";
import { db, check, insert, save, upload, download } from "@/lib/api";
import { sameDay } from "@/lib/format";
import { Badge, InfoPair } from "./shared";
const titles: Record<string, string> = {
  checkin: "Check in patient",
  booking: "New appointment",
  appointment: "Appointment details",
  order: "Imaging order details",
  result: "Upload imaging result",
  service: "Imaging service",
  cancel: "Cancel appointment",
  reschedule: "Reschedule appointment",
};
export default function PortalDialog({
  state,
  workspace,
}: {
  state: NonNullable<DialogState>;
  workspace: Workspace;
}) {
  const {
    appointments,
    orders,
    services,
    role,
    center,
    onStatus,
    advance: onOrderStatus,
    onDialog,
    navigate,
    run,
    busy,
  } = workspace;
  const [serviceId, setServiceId] = useState("");
  const [code, setCode] = useState("");
  const [matchedId, setMatchedId] = useState<string | null>(null);
  const matched = appointments.find(
    (a) =>
      a.id === matchedId &&
      a.code === code &&
      sameDay(a.date, new Date()) &&
      ["Confirmed", "Rescheduled"].includes(a.status),
  );
  const title = titles[state.kind];
  const appointment = appointments.find((a) => a.id === state.id);
  const order = orders.find((o) => o.id === state.id);
  const linkedBooking = order && appointments.find((a) => a.id === order.appointmentId);
  const waiting = order?.status === "Accepted" && !canPerformScan(linkedBooking?.status);
  const service = services.find((s) => s.id === state.id);
  const permittedChanges =
    appointment &&
    Date.parse(appointment.date) - (appointment.policy?.cutoff_hours ?? 0) * 3600000 > Date.now() &&
    !orders.some(
      (o) => o.appointmentId === appointment.id && !["New", "Accepted"].includes(o.status),
    );
  const onClose = () => onDialog(null);
  function handleCheckin() {
    const match = appointments.find(
      (a) =>
        a.code === code &&
        sameDay(a.date, new Date()) &&
        ["Confirmed", "Rescheduled"].includes(a.status),
    );
    if (!match) return void toast.error("No matching booking is available for check-in today.");
    setMatchedId(match.id);
  }
  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="dialog-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <header className="dialog-head">
          <div>
            <h2 id="dialog-title" className="text-[15px] font-bold">
              {title}
            </h2>
            <p className="mt-1 text-[10px] text-muted-foreground">Health Provida Imaging Center</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X size={15} />
          </button>
        </header>
        <div className="dialog-body">
          {" "}
          {state.kind === "checkin" && (
            <>
              <div className="info-banner">Enter the patient's six-character booking code.</div>
              <label className="form-field my-3">
                Scan QR pass
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    setMatchedId(null);
                    setCode("");
                    if (file)
                      void readPass(file, center.clinic_id)
                        .then(setCode)
                        .catch(() =>
                          toast.error(
                            "Pass unreadable or for a different center. Enter the code instead.",
                          ),
                        );
                  }}
                />
              </label>
              <label className="form-field">
                <span>Booking code</span>
                <div className="flex gap-2">
                  <input
                    className="field full uppercase"
                    maxLength={6}
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value.toUpperCase());
                      setMatchedId(null);
                    }}
                  />
                </div>
              </label>
              <div className="dialog-actions">
                <button className="btn btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  disabled={busy || !/^[A-Z0-9]{6}$/.test(code)}
                  onClick={handleCheckin}
                >
                  Look up booking
                </button>
              </div>
              {matched && (
                <div className="mt-4 rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between">
                    <strong className="text-[12px]">Patient and appointment found</strong>
                    <Badge>{matched.status}</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">Patient</span>
                      <strong className="mt-1 block">{matched.patient}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Booking</span>
                      <strong className="mt-1 block">{matched.id}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Scan</span>
                      <strong className="mt-1 block">{matched.service}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Time / location</span>
                      <strong className="mt-1 block">
                        {matched.time} · {matched.location}
                      </strong>
                    </div>
                  </div>
                  <button
                    className="btn btn-primary mt-4 w-full"
                    onClick={() => {
                      onStatus(matched.id, "Checked in");
                    }}
                  >
                    <ClipboardCheck size={14} /> Confirm patient check-in
                  </button>
                </div>
              )}
            </>
          )}{" "}
          {state.kind === "appointment" && appointment && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="eyebrow">BOOKING REFERENCE</span>
                  <h3 className="mt-1 text-[16px] font-bold">{appointment.id}</h3>
                  <span className="text-[10px] text-muted-foreground">
                    Booking pass {appointment.code}
                  </span>
                </div>
                <Badge>{appointment.status}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-surface-soft p-3 text-[10.5px]">
                <InfoPair label="Patient" value={appointment.patient} />
                <InfoPair label="Imaging service" value={appointment.service} />
                <InfoPair
                  label="Date and time"
                  value={`${new Date(appointment.date).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short" })} · ${appointment.time}`}
                />
                <InfoPair label="Location" value={appointment.location} />
                <InfoPair label="Payment" value={appointment.payment} />
                <InfoPair label="HMO eligibility" value={appointment.hmo} />
              </div>
              {appointment.orderId && (
                <div className="mt-4 flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <span className="text-[9.5px] text-muted-foreground">LINKED IMAGING ORDER</span>
                    <strong className="mt-1 block text-[11px]">{appointment.orderId}</strong>
                  </div>
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      onDialog({ kind: "order", id: appointment.orderId });
                    }}
                  >
                    View order <ArrowRight size={12} />
                  </button>
                </div>
              )}
              {role !== "Imaging Staff" && (
                <div className="dialog-actions flex-wrap justify-start">
                  {sameDay(appointment.date, new Date()) &&
                    ["Confirmed", "Rescheduled"].includes(appointment.status) && (
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          onDialog({ kind: "checkin" });
                        }}
                      >
                        <ClipboardCheck size={14} /> Check in
                      </button>
                    )}
                  {canRecordAttendance(
                    appointment.status,
                    new Date(appointment.date),
                    new Date(),
                  ) && (
                    <>
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          onStatus(appointment.id, "Attended");
                        }}
                      >
                        <Check size={14} /> Mark attended
                      </button>
                      <button
                        className="btn btn-secondary"
                        onClick={() => {
                          onStatus(appointment.id, "No-show");
                        }}
                      >
                        Mark no-show
                      </button>
                    </>
                  )}
                  {permittedChanges &&
                    ["Confirmed", "Rescheduled"].includes(appointment.status) && (
                      <>
                        <button
                          className="btn btn-secondary"
                          onClick={() => onDialog({ kind: "reschedule", id: appointment.id })}
                        >
                          <CalendarPlus size={14} /> Reschedule
                        </button>
                        <button
                          className="btn btn-danger"
                          onClick={() => onDialog({ kind: "cancel", id: appointment.id })}
                        >
                          Cancel booking
                        </button>
                      </>
                    )}
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <button className="text-link" onClick={() => navigate("Help & Support")}>
                  Report a problem
                </button>
                <button className="text-link" onClick={() => window.print()}>
                  <Printer size={12} className="inline" /> Print
                </button>
              </div>
            </>
          )}{" "}
          {state.kind === "order" && order && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="eyebrow">IMAGING ORDER</span>
                  <h3 className="mt-1 text-[16px] font-bold">{order.id}</h3>
                  <span className="text-[10px] text-muted-foreground">
                    Linked booking {order.appointmentId}
                  </span>
                </div>
                <Badge>{order.status}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-surface-soft p-3 text-[10.5px]">
                <InfoPair label="Patient" value={order.patient} />
                <InfoPair label="Imaging service" value={order.service} />
                <InfoPair label="Scheduled scan" value={order.scheduled} />
                <InfoPair
                  label="Appointment status"
                  value={linkedBooking?.status ?? "Unavailable"}
                />
                <InfoPair label="Location" value={order.location} />
                <InfoPair label="Expected turnaround" value={order.turnaround} />
                <InfoPair
                  label="Result document"
                  value={order.resultUploaded ? "Uploaded" : "Not uploaded"}
                />
              </div>
              {order.status !== "Cancelled" && (
                <ReferralReview
                  key={order.id}
                  booking={order.appointmentId}
                  run={run}
                  busy={busy}
                  canConfirm={["New", "Accepted"].includes(order.status)}
                />
              )}
              <div className="mt-4">
                {workspace.owner &&
                  ["New", "Accepted", "Scan performed", "Processing"].includes(order.status) && (
                    <label className="form-field mb-4">
                      Assigned imaging staff
                      <select
                        className="field"
                        value={
                          workspace.staff.find((s) => s.user_id === order.assignedTo)?.id ?? ""
                        }
                        disabled={busy}
                        onChange={(e) => {
                          const staff_key = e.target.value;
                          void run(
                            () =>
                              check(db().rpc("imaging_assign", { order_key: order.id, staff_key })),
                            "Assignment saved",
                          );
                        }}
                      >
                        <option value="" disabled>
                          Select staff at {order.location}
                        </option>
                        {workspace.staff
                          .filter(
                            (s) =>
                              s.active &&
                              s.role === "Imaging Staff" &&
                              s.location === order.location,
                          )
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                <span className="text-[10px] font-bold text-muted-foreground">ORDER TIMELINE</span>
                <div className="mt-2 flex flex-wrap gap-1">
                  {[
                    "New",
                    "Accepted",
                    "Scan performed",
                    "Processing",
                    "Result ready",
                    "Completed",
                  ].map((item) => (
                    <Badge key={item}>{item === order.status ? `● ${item}` : item}</Badge>
                  ))}
                </div>
              </div>
              <div className="dialog-actions flex-wrap">
                {order.status === "New" && (
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      onOrderStatus(order.id, "Accepted");
                    }}
                  >
                    Accept order
                  </button>
                )}
                {waiting && (
                  <span className="text-muted-foreground">Awaiting patient check-in</span>
                )}
                {order.status === "Accepted" && (
                  <button
                    disabled={busy || waiting}
                    className="btn btn-primary"
                    onClick={() => {
                      onOrderStatus(order.id, "Scan performed");
                    }}
                  >
                    Record scan performed
                  </button>
                )}
                {order.status === "Scan performed" && (
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      onOrderStatus(order.id, "Processing");
                    }}
                  >
                    Mark processing
                  </button>
                )}
                {order.status === "Processing" && !order.resultUploaded && (
                  <button
                    className="btn btn-primary"
                    onClick={() => onDialog({ kind: "result", id: order.id })}
                  >
                    <ImagePlus size={14} /> Upload result
                  </button>
                )}
                {order.resultUploaded && (
                  <button
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Withdraw this report and revoke all shared links? A replacement PDF will be required.",
                        )
                      )
                        void run(
                          () => invoke("imaging-report", { action: "withdraw", order: order.id }),
                          "Report withdrawn",
                        );
                    }}
                  >
                    Withdraw version {order.version}
                  </button>
                )}
                {order.resultUploaded && (
                  <button
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => run(() => download(order.id))}
                  >
                    <FileText size={14} /> View result
                  </button>
                )}
                {order.status === "Result ready" && (
                  <button
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => onOrderStatus(order.id, "Completed")}
                  >
                    Complete order
                  </button>
                )}
              </div>
            </>
          )}
          {!["appointment", "order", "checkin"].includes(state.kind) && (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const val = (name: string) => String(form.get(name) ?? "").trim();
                const clinic_id = center.clinic_id;
                if (state.kind === "booking" || state.kind === "reschedule") {
                  if (state.kind === "reschedule" && !appointment) return;
                  void run(
                    () =>
                      check(
                        db().rpc("imaging_book", {
                          center_id: clinic_id,
                          patient_name: val("patient"),
                          service_key: val("service") || null,
                          slot: val("date") + "T" + val("time") + ":00+01:00",
                          booking_id: appointment?.id ?? null,
                          change_note: val("reason") || null,
                        }),
                      ),
                    "Appointment saved",
                  );
                } else if (state.kind === "cancel" && appointment)
                  onStatus(appointment.id, "Cancelled", val("reason"));
                else if (state.kind === "result" && order)
                  void run(
                    () => upload(clinic_id, form.get("report") as File, order.id),
                    "Result uploaded",
                  );
                else if (state.kind === "service") {
                  const values = {
                    name: val("name"),
                    category: val("category"),
                    price: Number(val("price")),
                    duration: Number(val("duration")),
                    turnaround: val("turnaround"),
                    location: val("location"),
                    catalog_code: val("catalog") || null,
                    accessibility: val("accessibility"),
                    price_type: val("basis"),
                    booking_mode: val("booking_mode"),
                    confirmed: true,
                  };
                  void run(
                    () =>
                      service
                        ? save("imaging_services", "id", service.id, values)
                        : insert("imaging_services", { ...values, clinic_id }),
                    "Service saved",
                  );
                }
              }}
            >
              {state.kind === "service" && (
                <div className="form-grid">
                  <label className="form-field">
                    Service name
                    <input required name="name" className="field" defaultValue={service?.name} />
                  </label>
                  <label className="form-field">
                    Category
                    <input
                      required
                      name="category"
                      className="field"
                      list="categories"
                      defaultValue={service?.category}
                    />
                    <datalist id="categories">
                      {["MRI", "CT scan", "X-ray", "Ultrasound", "Mammography"].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </datalist>
                  </label>
                  <label className="form-field">
                    Location
                    <input
                      required
                      name="location"
                      className="field"
                      list="locations"
                      defaultValue={service?.location}
                    />
                    <datalist id="locations">
                      {workspace.locations.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </datalist>
                  </label>
                  <label className="form-field">
                    Price (NGN)
                    <input
                      required
                      name="price"
                      type="number"
                      min="0.01"
                      step="0.01"
                      className="field"
                      defaultValue={service?.price}
                    />
                  </label>
                  <label className="form-field">
                    Patient booking mode
                    <select
                      name="booking_mode"
                      className="field"
                      defaultValue={service?.booking_mode ?? "instant"}
                    >
                      <option value="instant">Instant Booking · Live schedule</option>
                      <option value="request">Request to Book · Reply in 2 open hours</option>
                    </select>
                  </label>
                  <label className="form-field">
                    Duration (minutes)
                    <input
                      required
                      name="duration"
                      type="number"
                      min="1"
                      max="720"
                      className="field"
                      defaultValue={service?.duration ?? 30}
                    />
                  </label>
                  <label className="form-field">
                    Catalogue code
                    <input
                      className="field"
                      name="catalog"
                      list="catalogue"
                      defaultValue={service?.catalog_code}
                    />
                    <datalist id="catalogue">
                      {workspace.catalog.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} · {c.synonyms?.join(", ")}
                        </option>
                      ))}
                    </datalist>
                  </label>
                  <label className="form-field">
                    Accessibility
                    <input
                      className="field"
                      name="accessibility"
                      defaultValue={service?.accessibility}
                    />
                  </label>
                  <label className="form-field">
                    Pricing basis
                    <select className="field" name="basis" defaultValue={service?.price_type}>
                      {["Fixed", "From", "Agreement"].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label className="form-field">
                    Result turnaround
                    <input
                      required
                      name="turnaround"
                      className="field"
                      defaultValue={service?.turnaround}
                    />
                  </label>
                </div>
              )}
              {state.kind === "booking" && (
                <>
                  <label className="form-field">
                    Patient name
                    <input required name="patient" className="field" autoComplete="off" />
                  </label>
                  <label className="form-field">
                    Imaging service
                    <select
                      required
                      className="select-field"
                      name="service"
                      value={serviceId}
                      onChange={(e) => setServiceId(e.target.value)}
                    >
                      <option value="">Choose service and location</option>
                      {services
                        .filter((s) => s.active)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} · {s.location} · ₦{s.price}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!services.some((s) => s.active) && (
                    <p className="warning-banner">
                      The center owner needs to activate a service before booking.
                    </p>
                  )}
                </>
              )}
              {["booking", "reschedule"].includes(state.kind) && (
                <>
                  {appointment && (
                    <label className="form-field">
                      Reason for change
                      <textarea required className="field" name="reason" />
                    </label>
                  )}
                  {!Object.keys(center.hours).length && (
                    <p className="warning-banner">
                      Set operating hours under Schedule &amp; Availability first.
                    </p>
                  )}
                  <SlotChoices
                    key={appointment?.id ?? serviceId}
                    appointment={appointment}
                    serviceId={serviceId}
                  />
                </>
              )}
              {state.kind === "cancel" && (
                <>
                  <p className="warning-banner">
                    Cancellation closes the linked order and releases the slot.{" "}
                    {appointment?.payment === "Paid" && (
                      <>The booked refund rate is {appointment.policy?.refund_percent ?? 100}%.</>
                    )}
                  </p>
                  <label className="form-field">
                    Reason
                    <textarea required name="reason" className="field" />
                  </label>
                </>
              )}
              {state.kind === "result" && order && (
                <>
                  <p className="info-banner">
                    {order.patient} · {order.service} · {order.scheduled}
                  </p>
                  <label className="form-field">
                    Report PDF (up to 10 MB)
                    <input
                      required
                      name="report"
                      className="field"
                      type="file"
                      accept="application/pdf,.pdf"
                    />
                  </label>
                </>
              )}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Go back
                </button>
                <button className="btn btn-primary" disabled={busy}>
                  {busy
                    ? "Saving…"
                    : state.kind === "cancel"
                      ? "Confirm cancellation"
                      : state.kind === "result"
                        ? "Upload result"
                        : "Save"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
