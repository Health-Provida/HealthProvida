import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, MapPin, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  money,
  placements,
  scanDate,
  services,
  slots,
  time,
  today,
  type ScanService,
} from "@/utils/imaging";
import { payForImaging } from "@/utils/paystack";
import { RequestForm } from "@/components/ScanRequests";
import PatientScans from "@/components/PatientScans";

const primary =
  "rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50";
const field =
  "block w-full rounded-xl border border-gray-300 bg-white p-3 text-base font-normal text-gray-900 focus:ring-2 focus:ring-emerald-500";

function Booking({ scan, onPaid }: { scan: ScanService; onPaid: () => void }) {
  const { user, profile } = useAuth();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [hold, setHold] = useState("");
  const total = (Math.round(scan.price * 100) + Math.round((scan.fee ?? 0) * 100)) / 100;
  const day = params.get("day") || today();
  const [selected, setSelected] = useState(params.get("slot") ?? "");
  const returnParams = new URLSearchParams(params);
  if (selected) returnParams.set("slot", selected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const times = useQuery({
    queryKey: ["scan-times", scan.service_id, day],
    queryFn: () => slots(scan.service_id, day),
    refetchInterval: busy ? false : 30000,
  });
  const available = times.data?.some((slot) => slot.starts_at === selected);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!available || busy || !user) return;
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) return setError("Enter your full name.");
    setBusy(true);
    setError("");
    try {
      await payForImaging(
        scan.service_id,
        selected,
        name,
        total,
        params.get("source") ?? "directory",
        setHold,
      );
      onPaid();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed. Check My scans before retrying.");
      setSelected("");
    } finally {
      setBusy(false);
      for (const key of ["scan-times", "scan-services", "patient-scans"]) {
        void client.invalidateQueries({ queryKey: [key] });
      }
    }
  }

  return (
    <form onSubmit={submit} className="mt-5 space-y-4 border-t pt-5">
      <label className="block max-w-xs text-sm font-semibold">
        Scan date
        <input
          type="date"
          min={today()}
          value={day}
          disabled={busy}
          className={field}
          onChange={(event) => {
            setSelected("");
            setError("");
            setParams(
              {
                service: scan.service_id,
                day: event.target.value,
                source: params.get("source") ?? "directory",
              },
              { replace: true },
            );
          }}
        />
      </label>
      {times.isLoading ? (
        <p role="status">Checking availability…</p>
      ) : times.isError ? (
        <p role="alert">
          {times.error.message}{" "}
          <button type="button" onClick={() => times.refetch()} className="underline">
            Retry
          </button>
        </p>
      ) : times.data?.length ? (
        <fieldset disabled={busy}>
          <legend className="mb-2 text-sm font-semibold">Available times in Lagos (WAT)</legend>
          <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto">
            {times.data.map(({ starts_at }) => (
              <button
                type="button"
                key={starts_at}
                aria-pressed={selected === starts_at}
                onClick={() => setSelected(starts_at)}
                className="rounded-lg border border-emerald-200 px-4 py-2 text-sm text-emerald-700 hover:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white"
              >
                {time(starts_at)}
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <p>No available times. Try another date.</p>
      )}
      {user ? (
        available && (
          <div className="space-y-4 rounded-xl bg-emerald-50 p-4">
            <label className="block text-sm font-semibold">
              Your full name
              <input
                name="name"
                autoComplete="name"
                required
                maxLength={150}
                defaultValue={profile?.full_name ?? ""}
                className={field}
              />
            </label>
            <p className="text-sm">
              {scan.service} · {scanDate(selected)} at {time(selected)} WAT · {scan.location}
            </p>
            <p>
              Scan {money(scan.price)} · Convenience fee {scan.fee ? money(scan.fee) : "waived"} ·
              Total {money(total)}
            </p>
            <p className="text-sm">
              On your first visit the imaging center may charge a separate card opening fee. It is
              excluded from this total.
            </p>
            {hold && <p role="status">Held until {time(hold)} WAT</p>}
            <button type="submit" className={primary} disabled={busy}>
              {busy ? "Checking payment…" : "Pay " + money(total) + " with Paystack"}
            </button>
          </div>
        )
      ) : (
        <Link
          to="/login"
          state={{
            from: { pathname: "/imaging", search: returnParams.toString() },
          }}
          className="inline-block font-semibold text-emerald-700"
        >
          Sign in to book this scan
        </Link>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}{" "}
          <Link className="underline" to="/appointments">
            View my scans
          </Link>
        </p>
      )}
    </form>
  );
}

export default function ImagingPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [paid, setPaid] = useState(false);
  const directory = useQuery({
    queryKey: ["scan-services"],
    queryFn: services,
    refetchInterval: (selectedRequest) =>
      selectedRequest.state.data?.some(
        (scan) => scan.service_id === params.get("service") && scan.booking_mode === "request",
      )
        ? 60000
        : false,
  });
  const selected = params.get("service");
  const center = params.get("center");
  const matches = directory.data?.filter((scan) => {
    if (center && String(scan.clinic_id) !== center) return false;
    if (selected) return scan.service_id === selected;
    const text = [
      scan.center_name,
      scan.address,
      scan.category,
      ...(scan.synonyms ?? []),
      scan.location,
      scan.service,
    ]
      .join(" ")
      .toLowerCase();
    return search
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((term) => text.includes(term));
  });
  function browse() {
    setParams({}, { replace: true });
    setPaid(false);
  }
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 pb-24 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">Imaging centers</h1>
        {user && (
          <Link to="/appointments" className="font-semibold text-emerald-700">
            My scans
          </Link>
        )}
      </div>
      {paid && user && (
        <>
          <p role="status" className="rounded-xl bg-teal-100 p-4 font-semibold text-teal-900">
            Payment received. Your scan is confirmed.
          </p>
          <PatientScans />
        </>
      )}
      {selected ? (
        <button className="font-semibold text-emerald-700" onClick={browse}>
          ← All scans
        </button>
      ) : (
        <label className="relative block">
          <Search className="absolute left-4 top-4 text-gray-400" size={20} />
          <input
            type="search"
            aria-label="Search imaging centers"
            className={field + " pl-12"}
            placeholder="Search by center, scan or location"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}
      {directory.isLoading && <p role="status">Finding imaging centers…</p>}
      {directory.isError && (
        <p role="alert">
          {directory.error.message}{" "}
          <button onClick={() => directory.refetch()} className="underline">
            Retry
          </button>
        </p>
      )}
      {matches?.length === 0 && (
        <p>No matching scans available. Try another center, scan or location.</p>
      )}
      {placements(matches ?? [], params.get("district") ?? "").map((scan) => (
        <article
          key={scan.service_id}
          className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-teal-700">
                <span className="rounded-md bg-emerald-100 text-emerald-900 px-2 py-1">
                  Imaging Center
                </span>{" "}
                {scan.category} {scan.sponsored && <span> · Promoted</span>}
              </p>
              <h2 className="text-xl font-bold text-gray-900">{scan.service}</h2>
              <p className="font-medium">
                {scan.center_name} {scan.rating && " · ★ " + scan.rating}
              </p>
              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">
                  Center details and preparation
                </summary>
                <p>
                  {scan.regulator} {scan.licence}{" "}
                  {scan.verified_at && " · Verified " + scanDate(scan.verified_at)}
                </p>
                {Object.entries(scan.hours ?? {}).map(([d, h]) => (
                  <p key={d}>
                    {["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][+d]} · {h.open} –{" "}
                    {h.close} WAT
                  </p>
                ))}
                <p>{scan.plans?.join(", ")}</p>
                <p>{scan.accessibility}</p>
                <p>{scan.preparation}</p>
                {scan.updated_at && (
                  <p>
                    {scan.price_type} · Updated {scanDate(scan.updated_at)}
                  </p>
                )}
              </details>
              <p className="text-sm font-semibold text-emerald-800">
                {scan.booking_mode === "request"
                  ? "Request to Book · Reply within 2 opening hours"
                  : "Instant Booking"}
              </p>
              {scan.next_available && (
                <p>
                  Next available {scanDate(scan.next_available)} · {time(scan.next_available)} WAT
                </p>
              )}
              <p className="flex items-center gap-2 text-sm text-gray-600">
                <MapPin size={16} />
                {scan.location} · {scan.address}
              </p>
              <p className="flex items-center gap-2 text-sm text-gray-600">
                <Clock size={16} />
                {scan.duration} min · Results in {scan.turnaround}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 sm:flex-col sm:items-end">
              <strong className="text-xl">{money(scan.price)}</strong>
              {scan.paused ? (
                <span>Bookings paused</span>
              ) : (
                !selected && (
                  <button
                    className={primary}
                    onClick={() => {
                      setPaid(false);
                      setParams({
                        service: scan.service_id,
                        source: scan.sponsored ? "promoted" : (params.get("source") ?? "directory"),
                      });
                      window.scrollTo(0, 0);
                    }}
                  >
                    {scan.booking_mode === "request" ? "Request to Book" : "Choose a time"}
                  </button>
                )
              )}
            </div>
          </div>
          {selected && !scan.paused && scan.booking_mode === "request" && (
            <RequestForm scan={scan} source={params.get("source") ?? "directory"} />
          )}
          {selected && !scan.paused && scan.booking_mode !== "request" && (
            <Booking
              scan={scan}
              onPaid={() => {
                browse();
                setPaid(true);
                window.scrollTo(0, 0);
              }}
            />
          )}
        </article>
      ))}
    </div>
  );
}
