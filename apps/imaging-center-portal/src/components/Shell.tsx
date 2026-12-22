import {
  Activity,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  HeartPulse,
  HelpCircle,
  LayoutDashboard,
  MapPin,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Stethoscope,
  Users,
  Wallet,
} from "lucide-react";

import { useState, useRef, type ReactElement } from "react";
import { Routes, Route, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { type Center, check, db } from "@/lib/api";
import { type Section, type DialogState, paths, allowed } from "@/lib/navigation";
import { type Data, type Workspace } from "@/lib/workspace";
import { Dashboard, AppointmentsPage, OrdersPage, ServicesPage } from "@/pages/Operations";
import {
  SchedulePage,
  PaymentsPage,
  PerformancePage,
  ReviewsPage,
  ProfilePage,
  VerificationPage,
  TeamPage,
  SettingsPage,
  SupportPage,
} from "@/pages/Management";
import PortalDialog from "./PortalDialog";
const pages: Record<Section, ReactElement> = {
  Overview: <Dashboard />,
  Appointments: <AppointmentsPage />,
  "Imaging Orders": <OrdersPage />,
  "Schedule & Availability": <SchedulePage />,
  "Services & Pricing": <ServicesPage />,
  "Payments & Payouts": <PaymentsPage />,
  Performance: <PerformancePage />,
  Reviews: <ReviewsPage />,
  "Center Profile": <ProfilePage />,
  Verification: <VerificationPage />,
  "Team & Staff": <TeamPage />,
  Settings: <SettingsPage />,
  "Help & Support": <SupportPage />,
};
const sections: { label: string; items: { name: Section; icon: typeof LayoutDashboard }[] }[] = [
  {
    label: "WORKSPACE",
    items: [
      { name: "Overview", icon: LayoutDashboard },
      { name: "Appointments", icon: CalendarDays },
      { name: "Imaging Orders", icon: ClipboardList },
      { name: "Schedule & Availability", icon: Clock3 },
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      { name: "Services & Pricing", icon: Stethoscope },
      { name: "Payments & Payouts", icon: Wallet },
      { name: "Performance", icon: Activity },
      { name: "Reviews", icon: Star },
    ],
  },
  {
    label: "ORGANISATION",
    items: [
      { name: "Center Profile", icon: HeartPulse },
      { name: "Verification", icon: ShieldCheck },
      { name: "Team & Staff", icon: Users },
      { name: "Settings", icon: Settings },
    ],
  },
  { label: "SUPPORT", items: [{ name: "Help & Support", icon: HelpCircle }] },
];
type Props = {
  data: Data;
  center: Center;
  centers: Center[];
  select: (id: number) => void;
  email: string;
  signOut: () => void;
};
export default function Shell({ data, center, centers, select, email, signOut }: Props) {
  const { role, notices } = data;
  const visible = sections
    .map((g) => ({ ...g, items: g.items.filter((i) => allowed(role, i.name)) }))
    .filter((g) => g.items.length);
  const router = useNavigate();
  const { pathname } = useLocation();
  const page = (Object.keys(paths) as Section[]).find((k) => paths[k] === pathname);
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("All locations");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const cache = useQueryClient();
  const unreadCount = notices.filter((n) => n.unread).length;
  function navigate(name: Section) {
    if (!allowed(role, name)) return;
    router(paths[name]);
    setSearch("");
    setMobileOpen(false);
    setNoticeOpen(false);
    setDialog(null);
  }
  const run: Workspace["run"] = async (fn, success) => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    try {
      if (!navigator.onLine) throw new Error("You’re offline. Reconnect and retry.");
      await fn();
      await cache.invalidateQueries();
      if (success) {
        toast.success(success);
        setDialog(null);
      }
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to save changes");
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const markRead = (id?: string) =>
    run(() => {
      const request = db()
        .from("imaging_notices")
        .update({ unread: false })
        .eq("clinic_id", center.clinic_id);
      return check(id ? request.eq("id", id) : request.eq("unread", true));
    });
  const markAllRead = () => markRead();
  const locations = [...new Set([...data.services, ...data.appointments].map((i) => i.location))];
  const workspace: Workspace = {
    ...data,
    email,
    signOut,
    center,
    run,
    busy,
    navigate,
    onDialog: setDialog,
    search,
    setSearch,
    location,
    setLocation,
    locations,
    onStatus: (id, status, reason) =>
      run(
        () =>
          check(
            db().rpc("imaging_attendance", {
              booking_id: id,
              next_status: status,
              reason: reason ?? null,
              center_id: center.clinic_id,
              pass_code: data.appointments.find((a) => a.id === id)?.code,
            }),
          ),
        "Appointment updated",
      ),
    advance: (id, status) =>
      run(
        () => check(db().rpc("imaging_advance", { order_key: id, next_status: status })),
        "Order updated",
      ),
  };
  return (
    <div className="portal-shell">
      {mobileOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`portal-sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
      >
        <div className="sidebar-brand">
          <img src={import.meta.env.BASE_URL + "health-provida-logo.png"} alt="Health Provida" />
        </div>
        <div className="sidebar-workspace">
          <span className="workspace-mark">
            <MapPin size={15} />
          </span>
          <div className="sidebar-workspace-copy">
            <strong>{center.clinics.practitioner_name}</strong>
            {centers.length > 1 ? (
              <select
                aria-label="Choose imaging center"
                className="max-w-full"
                value={center.clinic_id}
                onChange={(e) => select(Number(e.target.value))}
              >
                {centers.map((c) => (
                  <option key={c.clinic_id} value={c.clinic_id}>
                    {c.clinics.practitioner_name}
                  </option>
                ))}
              </select>
            ) : (
              <small>Imaging Center Portal</small>
            )}
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {visible.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  onClick={() => navigate(name)}
                  className={`nav-item ${page === name ? "is-active" : ""}`}
                  title={collapsed ? name : undefined}
                >
                  <Icon size={16} />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button className="btn btn-secondary" onClick={signOut}>
            Sign out
          </button>
        </div>{" "}
      </aside>
      <main className="portal-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu-button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={17} />
            </button>
            <button
              className="icon-button desktop-collapse"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelIcon collapsed={collapsed} />
            </button>
            {["Appointments", "Imaging Orders", "Services & Pricing"].includes(page!) && (
              <div className="topbar-search">
                <Search size={15} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search this page"
                  placeholder="Search this page…"
                />
              </div>
            )}{" "}
          </div>
          <div className="topbar-right">
            {" "}
            <div className="relative">
              <button
                className="icon-button"
                aria-label={`Notifications, ${unreadCount} unread`}
                onClick={() => setNoticeOpen(!noticeOpen)}
              >
                <Bell size={16} />
                {unreadCount > 0 && <span className="unread-dot" />}
              </button>
              {noticeOpen && (
                <div className="notice-panel">
                  <div className="flex items-center justify-between px-2 py-2">
                    <div>
                      <strong className="text-[12px]">Notifications</strong>
                      <div className="text-[10px] text-muted-foreground">{unreadCount} unread</div>
                    </div>
                    <button className="text-link" onClick={markAllRead}>
                      Mark all read
                    </button>
                  </div>
                  {notices.slice(0, 7).map((notice) => (
                    <button
                      className={`notice-item ${notice.unread ? "unread" : ""}`}
                      key={notice.id}
                      onClick={() => {
                        navigate(
                          notice.view === "orders"
                            ? "Imaging Orders"
                            : notice.view === "appointments"
                              ? "Appointments"
                              : notice.view === "schedule"
                                ? "Schedule & Availability"
                                : notice.view === "services"
                                  ? "Services & Pricing"
                                  : notice.view === "payments"
                                    ? "Payments & Payouts"
                                    : "Verification",
                        );
                        markRead(notice.id);
                      }}
                    >
                      <span className="notice-bullet" style={{ opacity: notice.unread ? 1 : 0 }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold">{notice.title}</span>
                        <span className="block text-[10px] text-muted-foreground">
                          {notice.detail}
                        </span>
                        <span className="notice-time">{notice.time}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button className="user-pill" onClick={() => navigate("Settings")}>
              <span className="user-avatar">{email.slice(0, 2).toUpperCase()}</span>
              <span className="topbar-user-copy">
                <strong className="block text-[11px]">{email}</strong>
                <span className="text-[10px] text-muted-foreground">{role}</span>
              </span>
              <ChevronDown size={14} className="hidden sm:block text-muted-foreground" />
            </button>
          </div>
        </header>
        <div className="page-body">
          <Routes>
            <Route element={<Outlet context={workspace} />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              {(Object.keys(pages) as Section[]).map((name) => (
                <Route
                  path={paths[name]}
                  key={name}
                  element={allowed(role, name) ? pages[name] : <Navigate to="/dashboard" replace />}
                />
              ))}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
        </div>
      </main>
      {dialog && (
        <PortalDialog key={dialog.kind + dialog.id} state={dialog} workspace={workspace} />
      )}
    </div>
  );
}
function PanelIcon({ collapsed }: { collapsed: boolean }) {
  return collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />;
}
