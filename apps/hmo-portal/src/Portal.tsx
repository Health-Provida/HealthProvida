import { lazy, useState, useEffect } from "react";
import {
  Link,
  NavLink,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useMatch,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import {
  LayoutDashboard,
  CalendarDays,
  ShieldCheck,
  Hospital,
  HeartPulse,
  ChartNoAxesCombined,
  FileText,
  Settings,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Bell,
  ChevronDown,
  X,
  RefreshCw,
} from "lucide-react";
import {
  workspace,
  initials,
  today,
  shift,
  range,
  reference,
  formatDate,
  week,
  labels,
  type Workspace,
} from "./data";
import { SignOut } from "./Auth";
import { Bookings, BookingDetails } from "./Bookings";
import { Network, Plans, ProviderDetails, PlanDetails } from "./Network";
import { Reports } from "./Reports";
import { Preferences, Support } from "./Settings";

const Overview = lazy(() =>
  import("./Insights").then((m) => ({ default: m.Overview })),
);
const Performance = lazy(() =>
  import("./Insights").then((m) => ({ default: m.Performance })),
);

const groups = [
  [
    "Workspace",
    [
      ["/", "Overview", LayoutDashboard],
      ["/bookings", "Member bookings", CalendarDays],
      ["/eligibility", "Eligibility", ShieldCheck],
      ["/providers", "Provider network", Hospital],
      ["/plans", "Plans & coverage", HeartPulse],
    ],
  ],
  [
    "Insights",
    [
      ["/performance", "Provider performance", ChartNoAxesCombined],
      ["/reports", "Reports", FileText],
    ],
  ],
  [
    "Preferences",
    [
      ["/settings", "Settings", Settings],
      ["/help", "Help & support", HelpCircle],
    ],
  ],
] as const;
const logo = import.meta.env.BASE_URL;
function Navigation({
  account,
  compact,
  collapse,
  close,
}: {
  account: Workspace["account"];
  compact?: boolean;
  collapse?: () => void;
  close?: () => void;
}) {
  return (
    <aside className={compact ? "compact" : ""}>
      <div className="brand">
        <Link to="/" onClick={close}>
          <img
            alt="HealthProvida"
            width={compact ? 32 : 143}
            src={logo + (compact ? "favicon.png" : "logo.png")}
          />
        </Link>
        {close && (
          <button aria-label="Close menu" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <nav aria-label="Main navigation">
        {groups.map(([group, items]) => (
          <div key={group}>
            <small>{group}</small>
            {items.map(([to, name, Icon]) => (
              <NavLink
                key={to}
                to={to}
                title={name}
                aria-label={name}
                end={to === "/"}
                onClick={close}
              >
                <Icon />
                <span>{name}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-footer">
        <Link to="/settings" className="org" onClick={close}>
          <b>{initials(account.organisation)}</b>
          <span>
            {account.organisation}
            <small>
              {account.name} · {account.title}
            </small>
          </span>
        </Link>
        {collapse && (
          <button
            className="plain"
            onClick={collapse}
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
            <span>Collapse sidebar</span>
          </button>
        )}
      </div>
    </aside>
  );
}
function Shell() {
  const { pathname } = useLocation();
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [popup, setPopup] = useState("");
  const [selection, select] = useState("7");
  const [day, setDay] = useState(today);
  const report = useMatch("/reports/:week")?.params.week;
  const bookingMatch = useMatch("/bookings/:id");
  const eligibilityMatch = useMatch("/eligibility/:id");
  const ref = bookingMatch?.params.id ?? eligibilityMatch?.params.id;
  const validWeek =
    report &&
    /^\d{4}-\d{2}-\d{2}$/.test(report) &&
    Number.isFinite(Date.parse(report));
  const period = validWeek
    ? week(report)
    : selection === "next"
      ? { start: day, end: shift(day, 29) }
      : selection === "prior"
        ? { start: shift(day, -13), end: shift(day, -7) }
        : { start: shift(day, 1 - Number(selection)), end: day };
  const detail =
    ref &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(ref)
      ? ref
      : undefined;
  const query = useQuery({
    queryKey: ["workspace", period, detail],
    queryFn: () => workspace(period, detail),
    refetchInterval: 60000,
  });
  const title =
    groups
      .flatMap((g) => [...g[1]])
      .find(
        ([slug]) => pathname === slug || pathname.startsWith(slug + "/"),
      )?.[1] ?? "Overview";
  useEffect(() => {
    document.title = title + " | HealthProvida HMO";
    window.scrollTo(0, 0);
    setPopup("");
  }, [pathname, title]);
  useEffect(() => {
    const timer = setInterval(() => setDay(today()), 60000);
    return () => clearInterval(timer);
  }, []);
  if (query.isError)
    return (
      <main className="centre">
        <section className="card stack">
          <h1>Workspace unavailable</h1>
          <p>Check your connection and account access, then try again.</p>
          <button onClick={() => query.refetch()}>
            <RefreshCw />
            Retry
          </button>
          <SignOut />
        </section>
      </main>
    );
  if (!query.data)
    return (
      <div className="centre" role="status">
        Loading your workspace…
      </div>
    );
  const data = query.data,
    account = data.account;
  const showPeriod =
    !ref &&
    !["/reports", "/plans", "/help", "/settings"].some((p) =>
      pathname.startsWith(p),
    );
  const periods = [
    ["7", range({ start: shift(day, -6), end: day })],
    ["prior", range({ start: shift(day, -13), end: shift(day, -7) })],
    ["30", "Last 30 days"],
    ["90", "Last 90 days"],
    ["next", "Next 30 days"],
  ];
  const datePicker = (
    <select
      aria-label="Reporting period"
      value={selection}
      onChange={(e) => select(e.target.value)}
    >
      {periods.map(([key, label]) => (
        <option key={key} value={key}>
          {label} (WAT)
        </option>
      ))}
    </select>
  );
  const updates = data.bookings
    .slice()
    .sort(
      (a, b) =>
        Date.parse(b.verified_at || b.requested_at) -
        Date.parse(a.verified_at || a.requested_at),
    )
    .slice(0, 4);
  return (
    <div
      className="shell"
      onKeyDown={(e) => {
        if (e.key === "Escape") setPopup("");
      }}
    >
      <div className="desktop-nav">
        <Navigation
          account={account}
          compact={compact}
          collapse={() => setCompact(!compact)}
        />
      </div>
      <div className="workspace">
        <header className="topbar">
          <Dialog.Root open={drawer} onOpenChange={setDrawer}>
            <Dialog.Trigger className="mobile-nav" aria-label="Open menu">
              <Menu />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content aria-describedby={undefined} className="drawer">
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <Navigation account={account} close={() => setDrawer(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <strong>{title}</strong>
          {showPeriod && <div className="wide-date">{datePicker}</div>}
          {popup && (
            <button
              aria-label="Dismiss menu"
              className="dismiss"
              onClick={() => setPopup("")}
            />
          )}
          <button
            aria-label="Open notifications"
            aria-expanded={popup === "updates"}
            onClick={() => setPopup(popup === "updates" ? "" : "updates")}
          >
            <Bell />
          </button>
          <button
            className="account"
            aria-label="Account menu"
            aria-expanded={popup === "user"}
            onClick={() => setPopup(popup === "user" ? "" : "user")}
          >
            <b>{initials(account.name)}</b>
            <span>{account.name}</span>
            <ChevronDown />
          </button>
          {popup === "user" && (
            <div className="popover">
              <strong>{account.name}</strong>
              <small>{account.email}</small>
              <Link
                to="/settings"
                onClick={() => setPopup("")}
                className="link"
              >
                Account settings
              </Link>
              <SignOut />
            </div>
          )}
          {popup === "updates" && (
            <div className="popover">
              <h2>Recent updates</h2>
              {data.weeks[0] && (
                <Link to={"/reports/" + data.weeks[0]}>
                  Weekly report available
                  <small>{range(week(data.weeks[0]))}</small>
                </Link>
              )}
              {updates.map((b) => (
                <Link key={b.id} to={"/eligibility/" + b.id}>
                  {reference(b.id)} · {labels[b.outcome]}
                  <small>
                    {formatDate(b.verified_at || b.requested_at, true)}
                  </small>
                </Link>
              ))}
              {!updates.length && !data.weeks.length && (
                <p>No updates in this period.</p>
              )}
            </div>
          )}
        </header>
        <main className="content stack" onClick={() => setPopup("")}>
          {showPeriod && <div className="narrow-date">{datePicker}</div>}
          <Outlet context={{ data, period }} />
        </main>
      </div>
    </div>
  );
}
export default function Portal() {
  // A session owns its own cache. Unmounting the protected routes discards it.
  const [queries] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, staleTime: 30000 },
        },
      }),
  );
  useEffect(() => () => queries.clear(), [queries]);
  return (
    <QueryClientProvider client={queries}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          {["bookings", "eligibility"].map((path) => (
            <Route key={path} path={path}>
              <Route
                index
                element={<Bookings eligibility={path === "eligibility"} />}
              />
              <Route
                path=":id"
                element={
                  <BookingDetails eligibility={path === "eligibility"} />
                }
              />
            </Route>
          ))}
          <Route path="providers" element={<Network />} />
          <Route path="providers/:id" element={<ProviderDetails />} />
          <Route path="plans" element={<Plans />} />
          <Route path="plans/:code" element={<PlanDetails />} />
          <Route path="performance" element={<Performance />} />
          <Route path="reports/:week?" element={<Reports />} />
          <Route path="settings" element={<Preferences />} />
          <Route path="help" element={<Support />} />
        </Route>
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </QueryClientProvider>
  );
}
