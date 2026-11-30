import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  NGN,
  bookingsSeries as mockBookingsSeries,
  ecosystemEvents as mockEcosystemEvents,
  encounters as mockEncounters,
  kpis as mockKpis,
  latencySeries as mockLatencySeries,
  providers as mockProviders,
  tariffs as mockTariffs,
} from "@/lib/mock-data";
import {
  fetchAdminActions,
  fetchBookingsSeries,
  fetchDashboardStats,
  fetchEncounters,
  fetchLatencySeries,
  fetchProviders,
  fetchTariffs,
} from "@/lib/supabase-queries";
import type { AdminAction, EcosystemEvent, Kpi } from "@/lib/types";

const chartTooltip = {
  contentStyle: {
    borderRadius: 8,
    border: "1px solid hsl(var(--border))",
    fontSize: 12,
  },
} as const;

function mapActionStatus(newStatus: string): EcosystemEvent["status"] {
  const s = newStatus.toLowerCase();
  if (["verified", "approved", "active", "settled", "completed"].includes(s)) {
    return "Success";
  }
  if (["rejected", "suspended", "reversed"].includes(s)) {
    return "Rejected";
  }
  if (["submitted", "under review", "pending", "changes required", "draft"].includes(s)) {
    return "Pending";
  }
  return "Info";
}

function formatEventTime(ts: string): string {
  if (!ts) return "—";
  const dt = new Date(ts);
  if (!Number.isNaN(dt.getTime())) {
    return dt.toLocaleTimeString("en-NG", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  const timeMatch = ts.match(/\d{2}:\d{2}/);
  return timeMatch ? timeMatch[0] : ts.slice(0, 5);
}

function actionsToEvents(actions: AdminAction[]): EcosystemEvent[] {
  return actions.slice(0, 7).map((a) => ({
    id: a.id,
    timestamp: formatEventTime(a.timestamp),
    entity: a.entityId ? `${a.entity} · ${a.entityId}` : a.entity,
    action: a.action,
    status: mapActionStatus(a.newStatus),
  }));
}

export default function Dashboard() {
  const statsQuery = useQuery({
    queryKey: ["dashboardStats"],
    queryFn: fetchDashboardStats,
  });
  const providersQuery = useQuery({
    queryKey: ["providers"],
    queryFn: fetchProviders,
  });
  const actionsQuery = useQuery({
    queryKey: ["adminActions"],
    queryFn: fetchAdminActions,
  });
  const encountersQuery = useQuery({
    queryKey: ["encounters"],
    queryFn: fetchEncounters,
  });
  const tariffsQuery = useQuery({
    queryKey: ["tariffs"],
    queryFn: fetchTariffs,
  });
  const bookingsSeriesQuery = useQuery({
    queryKey: ["bookingsSeries"],
    queryFn: fetchBookingsSeries,
  });
  const latencySeriesQuery = useQuery({
    queryKey: ["latencySeries"],
    queryFn: fetchLatencySeries,
  });

  const isLoading =
    statsQuery.isLoading ||
    providersQuery.isLoading ||
    actionsQuery.isLoading;

  const liveProviders = providersQuery.data ?? [];
  const providers = liveProviders.length > 0 ? liveProviders : mockProviders;

  const liveEncounters = encountersQuery.data ?? [];
  const encounters = liveEncounters.length > 0 ? liveEncounters : mockEncounters;

  const liveTariffs = tariffsQuery.data ?? [];
  const tariffs = liveTariffs.length > 0 ? liveTariffs : mockTariffs;

  const bookingsSeries =
    bookingsSeriesQuery.data && bookingsSeriesQuery.data.length > 0
      ? bookingsSeriesQuery.data
      : mockBookingsSeries;

  const latencySeries =
    latencySeriesQuery.data && latencySeriesQuery.data.length > 0
      ? latencySeriesQuery.data
      : mockLatencySeries;

  const ecosystemEvents =
    actionsQuery.data && actionsQuery.data.length > 0
      ? actionsToEvents(actionsQuery.data)
      : mockEcosystemEvents;

  const stats = statsQuery.data;
  const hasLiveStats =
    !!stats &&
    (stats.total_providers > 0 ||
      stats.active_providers > 0 ||
      stats.total_bookings_today > 0 ||
      stats.total_encounters_today > 0 ||
      stats.platform_revenue_mtd > 0 ||
      liveProviders.length > 0);

  const pendingVerification = providers.filter(
    (p) =>
      p.verification === "Submitted" ||
      p.verification === "Under Review" ||
      p.verification === "Changes Required",
  );
  const verifiedProvidersCount = providers.filter((p) => p.verification === "Verified").length;
  const longWaits = encounters.filter((e) => e.status === "High Wait Time");
  const pendingTariffsCount = tariffs.filter(
    (t) => t.status === "Under Review" || t.status === "Draft",
  ).length;

  const kpis: Kpi[] = hasLiveStats && stats
    ? [
        {
          id: "bookings",
          label: "Active Bookings",
          value: stats.total_bookings_today.toLocaleString(),
          change: 8.4,
          description: `Across ${stats.active_providers || verifiedProvidersCount} active facilities`,
        },
        {
          id: "encounters",
          label: "Live Hospital Encounters",
          value: (stats.total_encounters_today || liveEncounters.length).toLocaleString(),
          change: 4.1,
          description: "Checked-in patients right now",
        },
        {
          id: "verified",
          label: "Verified Providers",
          value: (verifiedProvidersCount || stats.active_providers).toLocaleString(),
          change: 2.7,
          description: `${stats.total_providers || providers.length} total registered`,
        },
        {
          id: "pending",
          label: "Pending Verifications",
          value: (stats.pending_verification || pendingVerification.length).toLocaleString(),
          change: -12.5,
          description: "Awaiting governance decision",
        },
        {
          id: "latency",
          label: "Authorization Latency",
          value: `${stats.avg_hmo_latency_mins}m`,
          change: -18.3,
          description: "Median across connected HMOs",
        },
        {
          id: "revenue",
          label: "Platform Revenue (MTD)",
          value: NGN(stats.platform_revenue_mtd, true),
          change: 9.8,
          description: "Commission, SaaS and placements",
        },
        ...mockKpis.filter((k) => k.id === "auth" || k.id === "gtv"),
      ]
    : mockKpis;

  if (isLoading) {
    return (
      <>
        <PageHeader
          title="Platform overview"
          description="Ecosystem health across providers, patients, HMOs and revenue — updated every 60 seconds."
        />
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-5 space-y-3">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-3 w-36" />
              </CardContent>
            </Card>
          ))}
        </section>
        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardContent className="p-6">
              <Skeleton className="h-72 w-full" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <Skeleton className="h-72 w-full" />
            </CardContent>
          </Card>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Platform overview"
        description="Ecosystem health across providers, patients, HMOs and revenue — updated every 60 seconds."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/analytics">Open analytics</Link>
            </Button>
            <Button asChild>
              <Link to="/verification">Review queue ({pendingVerification.length})</Link>
            </Button>
          </>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <StatCard
            key={kpi.id}
            label={kpi.label}
            value={kpi.value}
            change={kpi.change}
            description={kpi.description}
          />
        ))}
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">
              Bookings and completed encounters
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={bookingsSeries} margin={{ left: -18, right: 8, top: 4 }}>
                <defs>
                  <linearGradient id="gBookings" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip {...chartTooltip} />
                <Area
                  type="monotone"
                  dataKey="bookings"
                  stroke="var(--color-primary)"
                  fill="url(#gBookings)"
                  strokeWidth={2}
                  name="Bookings"
                />
                <Area
                  type="monotone"
                  dataKey="encounters"
                  stroke="var(--color-brand-blue)"
                  fill="transparent"
                  strokeWidth={2}
                  name="Encounters"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">
              Median HMO authorization latency (mins)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={latencySeries} margin={{ left: -22, right: 8, top: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip {...chartTooltip} />
                <Line
                  type="monotone"
                  dataKey="minutes"
                  stroke="var(--color-brand-blue)"
                  strokeWidth={2}
                  dot={false}
                  name="Minutes"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-semibold">Ecosystem activity today</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/activity">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-0 divide-y divide-border p-0">
            {ecosystemEvents.map((event) => (
              <div key={event.id} className="flex items-center gap-3 px-6 py-3">
                <span className="w-12 shrink-0 text-xs tabular-nums text-muted-foreground">
                  {event.timestamp}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground">{event.action}</p>
                  <p className="truncate text-xs text-muted-foreground">{event.entity}</p>
                </div>
                <StatusBadge status={event.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-semibold">Attention required</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/encounters">Encounters</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-3">
              <p className="text-sm font-medium text-destructive">
                {longWaits.length} encounters breaching wait-time SLA
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {longWaits.length > 0
                  ? `Longest: ${Math.max(...longWaits.map((e) => e.waitMinutes))} minutes at ${longWaits[0]?.hospital}`
                  : "All monitored encounters are within wait-time SLA."}
              </p>
            </div>
            <div className="rounded-lg border border-warning/35 bg-warning/10 p-3">
              <p className="text-sm font-medium text-foreground">
                {pendingVerification.length} facilities awaiting verification
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Target decision window is 72 hours from submission.
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-foreground">Tariff reviews open</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {pendingTariffsCount} regional benchmark{pendingTariffsCount === 1 ? " is" : "s are"}{" "}
                pending sign-off.
              </p>
              <Button variant="outline" size="sm" className="mt-2" asChild>
                <Link to="/tariffs">Open tariffs</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
