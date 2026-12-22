import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { checkout } from "@/utils/paystack";
import {
  labRpc,
  naira,
  wat,
  input,
  button,
  panel,
  errorMessage,
  type Service,
  type Quote,
} from "@/utils/diagnostics";

function Booking({ items, source }: { items: Service[]; source: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [date, setDate] = useState(query.get("day") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hold, setHold] = useState("");
  const s = items[0];
  const params = { site: s.branch, kind: s.method, items: items.map((t) => t.test) };
  const times = useQuery({
    queryKey: ["lab-windows", params, date],
    enabled: !!date,
    queryFn: () => labRpc<{ quote: Quote; slots: string[] }>("lab_slots", { ...params, day: date }),
    refetchOnWindowFocus: false,
  });
  const q = times.data?.quote;
  const home = s.method === "home";
  const request = s.mode === "request" || items.some((t) => t.price_type !== "fixed");
  const total = items.reduce((sum, t) => sum + t.total, s.fee);
  return (
    <form
      className={panel}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!q || busy) return;
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          const visitId = await labRpc<string>("lab_reserve", {
            ...params,
            slot: f.get("slot"),
            location: f.get("address"),
            district: f.get("district"),
            alternative_window: f.get("alternative"),
            expected: q,
            attribution: source,
          });
          if (!q.request)
            await checkout({ serviceType: "lab", visitId, expectedAmount: q.total }, setHold);
          navigate("/appointments");
        } catch (e) {
          setError(errorMessage(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="font-bold text-xl">
        {s.lab} · {s.site}
      </h2>
      <p>{s.address}</p>
      <p>
        {home ? "Home collection · two-hour visit" : "Walk-in"} ·{" "}
        {request ? "Request to book · reply within two opening hours" : "Instant booking"}
      </p>
      {items.map((t) => (
        <div key={t.test}>
          <p className="font-semibold">
            {t.name} · {t.price_type === "from" ? "From " : ""}
            {t.price_type === "on-request" ? "On request" : naira(t.total)}
          </p>
          <p>
            {t.sample} · {t.preparation} · {t.turnaround} h
          </p>
        </div>
      ))}
      <p>
        Collection {naira(s.fee)} · Included service margin{" "}
        {naira(items.reduce((sum, t) => sum + t.margin, 0))}
      </p>
      <p className="font-semibold">
        {items.some((t) => t.price_type === "on-request")
          ? "Final total on request"
          : (request ? "Estimated total" : "Total") + " · " + naira(total)}
      </p>
      <p className="text-sm">
        A first-visit card opening fee may apply at the laboratory. It is outside this total.
      </p>
      {home && (
        <>
          <label className="block">
            Collection address and landmark
            <input className={input} name="address" required minLength={5} />
          </label>
          <label className="block">
            Service area
            <select name="district" required className={input}>
              {s.areas.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        </>
      )}
      <label className="block">
        Preferred date (WAT)
        <input
          required
          type="date"
          className={input}
          min={new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Lagos" })}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {times.isError && <p role="alert">{times.error.message}</p>}
      {q &&
        (times.data?.slots.length ? (
          <label className="block">
            {request ? "Preferred window" : "Available windows"}
            <select name="slot" className={input} required>
              <option value="">Choose a time</option>
              {times.data.slots.map((t) => (
                <option key={t} value={t}>
                  {wat(t)} –{" "}
                  {new Date(Date.parse(t) + q.minutes * 60000).toLocaleTimeString("en-GB", {
                    timeZone: "Africa/Lagos",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <button
            type="button"
            className="underline"
            onClick={() =>
              setDate(new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10))
            }
          >
            No availability. Check the next day
          </button>
        ))}
      {request && (
        <label className="block">
          Alternative window
          <input name="alternative" className={input} placeholder="For example, Friday afternoon" />
        </label>
      )}
      {q && Math.round(q.total * 100) !== Math.round(total * 100) && (
        <p role="alert">The price changed. Refresh the list and review the new quote.</p>
      )}
      {hold && <p>Held until {wat(hold)}</p>}
      {error && (
        <p role="alert">
          {error}{" "}
          <Link className="underline" to="/appointments">
            Check my appointments
          </Link>
        </p>
      )}
      {user ? (
        <button
          className={button}
          disabled={
            busy ||
            !times.data?.slots.length ||
            Math.round((q?.total ?? 0) * 100) !== Math.round(total * 100)
          }
        >
          {busy ? "Please wait…" : request ? "Send booking request" : "Pay " + naira(total)}
        </button>
      ) : (
        <Link
          to="/login"
          state={{
            from: {
              pathname: "/laboratories",
              search: new URLSearchParams({
                lab: String(s.org),
                branch: String(s.branch),
                method: s.method,
                tests: items.map((t) => t.test).join(","),
                day: date,
                source,
              }).toString(),
            },
          }}
          className="underline"
        >
          Sign in to book
        </Link>
      )}
    </form>
  );
}
function Listing({
  service: s,
  promoted,
  choose,
  selected,
}: {
  service: Service;
  promoted: boolean;
  choose: () => void;
  selected: boolean;
}) {
  const shown = useRef(false);
  const [reviews, setReviews] = useState(false);
  const feedback = useQuery({
    queryKey: ["lab-reviews", s.org],
    queryFn: () =>
      labRpc<{ ratings: { Overall: number }; comment: string; reply?: string }[]>("lab_reviews", {
        org_id: s.org,
      }),
    enabled: reviews,
  });
  useEffect(() => {
    if (promoted && !shown.current) {
      shown.current = true;
      void labRpc("lab_promotion", { promo: s.promotion, clicked: false }).catch(() => {});
    }
  }, [s.promotion, promoted]);
  return (
    <article className={panel}>
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="font-bold text-lg">{s.name}</h2>
        <strong>
          {s.price_type === "from" ? "From " : ""}
          {s.price_type === "on-request" ? "On request" : naira(s.total)}
        </strong>
      </div>
      {promoted && <strong className="text-teal-800">Promoted</strong>}
      <p>
        {s.lab} · {s.site} · {s.address}
      </p>
      <p>
        {s.method === "home" ? "Home collection + " + naira(s.fee) : "Walk-in"} ·{" "}
        {s.mode === "instant" && s.price_type === "fixed" ? "Instant booking" : "Request to book"} ·{" "}
        {s.turnaround} h
      </p>
      <p className="text-sm">
        {s.sample} · {s.preparation} {s.margin > 0 && " · Includes " + naira(s.margin) + " margin"}
      </p>
      <div className="flex gap-4">
        <button
          className={button}
          disabled={s.paused}
          onClick={() => {
            if (promoted)
              void labRpc("lab_promotion", { promo: s.promotion, clicked: true }).catch(() => {});
            choose();
          }}
        >
          {s.paused ? "Bookings paused" : selected ? "Remove test" : "Add test"}
        </button>
        <button onClick={() => setReviews(!reviews)}>Reviews</button>
      </div>
      {reviews &&
        (feedback.data?.length ? (
          feedback.data.map((r, i) => (
            <p key={i}>
              {r.ratings.Overall}/5 · {r.comment} {r.reply && " · Lab reply — " + r.reply}
            </p>
          ))
        ) : (
          <p>No public reviews yet.</p>
        ))}
    </article>
  );
}
export default function Laboratories() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [method, setMethod] = useState(params.get("method") ?? "");
  const [basket, setBasket] = useState<Service[]>([]);
  const results = useQuery({
    queryKey: ["lab-directory"],
    queryFn: () => labRpc<Service[]>("lab_directory"),
  });
  const restored = useRef(false);
  useEffect(() => {
    if (!results.data || restored.current) return;
    restored.current = true;
    const ids = params.get("tests")?.split(",") ?? [];
    if (ids.length)
      setBasket(
        results.data.filter(
          (t) =>
            String(t.branch) === params.get("branch") &&
            t.method === params.get("method") &&
            ids.includes(String(t.test)) &&
            !t.paused,
        ),
      );
  }, [params, results.data]);
  const matches =
    results.data
      ?.filter(
        (s) =>
          (!method || s.method === method) &&
          (!params.get("lab") || String(s.org) === params.get("lab")) &&
          (!params.get("branch") || String(s.branch) === params.get("branch")) &&
          (!basket.length || (s.branch === basket[0].branch && s.method === basket[0].method)) &&
          search
            .toLowerCase()
            .trim()
            .split(/\s+/)
            .every((term) =>
              [s.lab, s.site, s.name, s.address, s.category, s.local_name, ...s.synonyms]
                .join(" ")
                .toLowerCase()
                .includes(term),
            ),
      )
      .sort((a, b) => a.total + a.fee - b.total - b.fee) ?? [];
  // Keep promotions in organic results too, but reserve at most one paid placement per five.
  const first = matches.findIndex((s) => !!s.promotion);
  const promoted = matches.length >= 5 && first >= 0;
  if (promoted) matches.unshift(...matches.splice(first, 1));
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      <div className="flex flex-wrap gap-4 justify-between">
        <h1 className="text-3xl font-bold">Compare laboratory tests</h1>
        <Link className="text-emerald-800 font-semibold" to="/appointments">
          My appointments
        </Link>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="flex-1">
          Search by test, lab or location
          <input className={input} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          Collection method
          <select
            value={method}
            className={input}
            onChange={(e) => {
              setBasket([]);
              setMethod(e.target.value);
            }}
          >
            <option value="">All</option>
            <option value="walkin">Walk-in</option>
            <option value="home">Home collection</option>
          </select>
        </label>
      </div>
      {basket.length > 0 && (
        <p>
          Showing compatible tests for {basket[0].site}.{" "}
          <button className="underline" onClick={() => setBasket([])}>
            Clear basket
          </button>
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {matches.map((s, i) => {
            const selected = basket.some((t) => t.test === s.test);
            return (
              <Listing
                key={[s.branch, s.method, s.test].join("/")}
                service={s}
                promoted={promoted && i === 0}
                selected={
                  selected && s.method === basket[0]?.method && s.branch === basket[0]?.branch
                }
                choose={() => {
                  setBasket(selected ? basket.filter((t) => t.test !== s.test) : [...basket, s]);
                  setSearch("");
                }}
              />
            );
          })}
          {!matches.length && (
            <p>
              {results.isLoading
                ? "Checking laboratories…"
                : results.error?.message || "No matching verified tests."}
            </p>
          )}
        </div>
        {basket.length > 0 ? (
          <Booking
            key={basket.map((t) => t.test).join("-")}
            items={basket}
            source={params.get("source") ?? "directory"}
          />
        ) : (
          <div className="rounded-2xl bg-[#F5FBF3] p-6">
            <h2 className="text-xl font-semibold">Your tests</h2>
            <p className="mt-3">
              Choose tests at one branch for a single visit and one collection fee.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
