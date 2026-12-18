import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, MapPin, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  money,
  scanDate,
  services,
  slots,
  time,
  today,
  type ScanService,
} from "@/utils/imaging";
import { payForImaging } from "@/utils/paystack";
import PatientScans from "@/components/PatientScans";

const primary =
  "rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const field =
  "block w-full rounded-xl border border-gray-300 bg-white p-3 text-base font-normal text-gray-900 focus:ring-2 focus:ring-blue-500";

function Booking({ scan, onPaid }: { scan: ScanService; onPaid: () => void }) {
  const { user, profile } = useAuth();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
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
      await payForImaging(scan.service_id, selected, name, scan.price);
      onPaid();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Checkout failed. Check My scans before retrying.",
      );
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
              { service: scan.service_id, day: event.target.value },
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
          <button
            type="button"
            onClick={() => times.refetch()}
            className="underline"
          >
            Retry
          </button>
        </p>
      ) : times.data?.length ? (
        <fieldset disabled={busy}>
          <legend className="mb-2 text-sm font-semibold">
            Available times in Lagos (WAT)
          </legend>
          <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto">
            {times.data.map(({ starts_at }) => (
              <button
                type="button"
                key={starts_at}
                aria-pressed={selected === starts_at}
                onClick={() => setSelected(starts_at)}
                className="rounded-lg border border-blue-200 px-4 py-2 text-sm text-blue-700 hover:border-blue-700 aria-pressed:bg-blue-700 aria-pressed:text-white"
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
          <div className="space-y-4 rounded-xl bg-blue-50 p-4">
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
              {scan.service} · {scanDate(selected)} at {time(selected)} WAT ·{" "}
              {scan.location}
            </p>
            <button type="submit" className={primary} disabled={busy}>
              {busy
                ? "Checking payment…"
                : "Pay " + money(scan.price) + " with Paystack"}
            </button>
          </div>
        )
      ) : (
        <Link
          to="/login"
          state={{
            from: { pathname: "/imaging", search: returnParams.toString() },
          }}
          className="inline-block font-semibold text-blue-700"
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
  });
  const selected = params.get("service");
  const matches = directory.data?.filter((scan) => {
    if (selected) return scan.service_id === selected;
    const text = [
      scan.center_name,
      scan.address,
      scan.category,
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
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">
          Imaging centres
        </h1>
        {user && (
          <Link to="/appointments" className="font-semibold text-blue-700">
            My scans
          </Link>
        )}
      </div>
      {paid && user && (
        <>
          <p
            role="status"
            className="rounded-xl bg-teal-100 p-4 font-semibold text-teal-900"
          >
            Payment received. Your scan is confirmed.
          </p>
          <PatientScans />
        </>
      )}
      {selected ? (
        <button className="font-semibold text-blue-700" onClick={browse}>
          ← All scans
        </button>
      ) : (
        <label className="relative block">
          <Search className="absolute left-4 top-4 text-gray-400" size={20} />
          <input
            type="search"
            aria-label="Search imaging centres"
            className={field + " pl-12"}
            placeholder="Search by centre, scan or location"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}
      {directory.isLoading && <p role="status">Finding imaging centres…</p>}
      {directory.isError && (
        <p role="alert">
          {directory.error.message}{" "}
          <button onClick={() => directory.refetch()} className="underline">
            Retry
          </button>
        </p>
      )}
      {matches?.length === 0 && (
        <p>
          No matching scans available. Try another centre, scan or location.
        </p>
      )}
      {matches?.map((scan) => (
        <article
          key={scan.service_id}
          className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-teal-700">
                {scan.category}
              </p>
              <h2 className="text-xl font-bold text-gray-900">
                {scan.service}
              </h2>
              <p className="font-medium">{scan.center_name}</p>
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
              {!selected && (
                <button
                  className={primary}
                  onClick={() => {
                    setPaid(false);
                    setParams({ service: scan.service_id });
                    window.scrollTo(0, 0);
                  }}
                >
                  Choose a time
                </button>
              )}
            </div>
          </div>
          {selected && (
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
