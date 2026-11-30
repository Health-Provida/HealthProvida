import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Edit3,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hmoAccounts as seedHmos, NGN, providers as seedProviders } from "@/lib/mock-data";
import {
  createHmoAccount,
  deleteHmoAccount,
  fetchHmoAccounts,
  fetchHmoClinics,
  updateHmoAccount,
  type HmoAccountInput,
  type HmoClinicAcceptance,
  type ManagedHmoStatus,
} from "@/lib/supabase-queries";
import type { HmoAccount, HmoPlan } from "@/lib/types";

const ALL = "All";

interface EditableHmo extends Omit<HmoAccount, "status"> {
  status: ManagedHmoStatus;
}

function emptyHmo(): EditableHmo {
  return {
    id: "",
    name: "",
    members: 0,
    networkProviders: 0,
    plan: "FREE",
    status: "Active",
    monthlyRevenue: 0,
    renewalDate: new Date().toISOString().slice(0, 10),
    contact: "",
    authorizationLatencyMins: 12,
  };
}

export default function HmoManagement() {
  const queryClient = useQueryClient();
  const [fallbackHmos, setFallbackHmos] = useState<EditableHmo[]>(seedHmos);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [planFilter, setPlanFilter] = useState<string>(ALL);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EditableHmo | null>(null);
  const [isNew, setIsNew] = useState(false);

  const [clinicsHmo, setClinicsHmo] = useState<EditableHmo | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EditableHmo | null>(null);

  const { data: remoteHmos, isLoading } = useQuery({
    queryKey: ["hmo-accounts"],
    queryFn: fetchHmoAccounts,
  });

  const usingFallback = !remoteHmos || remoteHmos.length === 0;
  const hmos: EditableHmo[] = useMemo(
    () => (usingFallback ? fallbackHmos : (remoteHmos as EditableHmo[])),
    [usingFallback, fallbackHmos, remoteHmos],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hmos.filter((h) => {
      const matchesSearch =
        !q || h.name.toLowerCase().includes(q) || h.contact.toLowerCase().includes(q);
      const matchesStatus = statusFilter === ALL || h.status === statusFilter;
      const matchesPlan = planFilter === ALL || h.plan === planFilter;
      return matchesSearch && matchesStatus && matchesPlan;
    });
  }, [hmos, query, statusFilter, planFilter]);

  const { data: remoteClinics, isLoading: clinicsLoading } = useQuery({
    queryKey: ["hmo-clinics", clinicsHmo?.id, clinicsHmo?.name],
    queryFn: () =>
      clinicsHmo ? fetchHmoClinics(clinicsHmo.id, clinicsHmo.name) : Promise.resolve([]),
    enabled: Boolean(clinicsHmo),
  });

  const acceptingClinics: HmoClinicAcceptance[] = useMemo(() => {
    if (!clinicsHmo) return [];
    if (remoteClinics && remoteClinics.length > 0) return remoteClinics;

    const targetName = clinicsHmo.name.toLowerCase();
    return seedProviders
      .filter((p) =>
        p.hmoMatches.some(
          (m) => m.hmoId === clinicsHmo.id || m.hmoName.toLowerCase() === targetName,
        ),
      )
      .map((p) => {
        const match = p.hmoMatches.find(
          (m) => m.hmoId === clinicsHmo.id || m.hmoName.toLowerCase() === targetName,
        );
        return {
          id: p.id,
          name: p.name,
          city: p.city,
          state: p.state,
          type: p.type,
          address: p.address,
          status: p.status,
          verification: p.verification,
          plans: match?.plans ?? [],
          matchStatus: match?.status ?? "Matched",
        };
      });
  }, [clinicsHmo, remoteClinics]);

  const saveMutation = useMutation({
    mutationFn: async (payload: { isNew: boolean; item: EditableHmo }) => {
      const input: HmoAccountInput = {
        name: payload.item.name,
        members: payload.item.members,
        networkProviders: payload.item.networkProviders,
        plan: payload.item.plan,
        status: payload.item.status,
        monthlyRevenue: payload.item.monthlyRevenue,
        renewalDate: payload.item.renewalDate,
        contact: payload.item.contact,
        authorizationLatencyMins: payload.item.authorizationLatencyMins,
      };
      if (payload.isNew) {
        return createHmoAccount(input);
      }
      if (usingFallback) return null;
      return updateHmoAccount(payload.item.id, input);
    },
    onSuccess: (created, variables) => {
      if (usingFallback && !created) {
        setFallbackHmos((prev) => {
          if (variables.isNew) {
            const newId = `HMO-${String(prev.length + 1).padStart(2, "0")}`;
            return [{ ...variables.item, id: newId }, ...prev];
          }
          return prev.map((h) => (h.id === variables.item.id ? variables.item : h));
        });
      }
      queryClient.invalidateQueries({ queryKey: ["hmo-accounts"] });
      setFormOpen(false);
      setEditing(null);
      toast.success(
        variables.isNew
          ? `${variables.item.name} added to HMO directory`
          : `${variables.item.name} updated`,
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to save HMO");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ hmo, active }: { hmo: EditableHmo; active: boolean }) => {
      const nextStatus: ManagedHmoStatus = active ? "Active" : "Inactive";
      if (!usingFallback) {
        await updateHmoAccount(hmo.id, { status: nextStatus });
      }
      return { hmo, nextStatus };
    },
    onSuccess: ({ hmo, nextStatus }) => {
      if (usingFallback) {
        setFallbackHmos((prev) =>
          prev.map((item) => (item.id === hmo.id ? { ...item, status: nextStatus } : item)),
        );
      }
      queryClient.invalidateQueries({ queryKey: ["hmo-accounts"] });
      toast.success(
        `${hmo.name} ${nextStatus === "Active" ? "activated" : "deactivated"}`,
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update HMO status");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (hmo: EditableHmo) => {
      if (!usingFallback) {
        await deleteHmoAccount(hmo.id);
      }
      return hmo;
    },
    onSuccess: (hmo) => {
      if (usingFallback) {
        setFallbackHmos((prev) => prev.filter((item) => item.id !== hmo.id));
      }
      queryClient.invalidateQueries({ queryKey: ["hmo-accounts"] });
      setDeleteTarget(null);
      toast.success(`${hmo.name} removed`);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete HMO");
    },
  });

  const stats = useMemo(() => {
    const active = hmos.filter((h) => h.status === "Active");
    const premium = hmos.filter((h) => h.plan === "PREMIUM").length;
    const totalProviders = hmos.reduce((sum, h) => sum + h.networkProviders, 0);
    const totalRevenue = hmos.reduce((sum, h) => sum + h.monthlyRevenue, 0);
    const totalMembers = hmos.reduce((sum, h) => sum + h.members, 0);
    return {
      total: hmos.length,
      activeCount: active.length,
      premium,
      totalProviders,
      totalRevenue,
      totalMembers,
    };
  }, [hmos]);

  const openCreate = () => {
    setIsNew(true);
    setEditing(emptyHmo());
    setFormOpen(true);
  };

  const openEdit = (hmo: EditableHmo) => {
    setIsNew(false);
    setEditing({ ...hmo });
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) {
      toast.error("HMO name is required");
      return;
    }
    saveMutation.mutate({ isNew, item: editing });
  };

  return (
    <>
      <PageHeader
        title="HMO management"
        description="Manage accredited Health Maintenance Organisations, subscription tiers, activation status, and accepting clinic networks."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Add HMO
          </Button>
        }
      />

      <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Registered HMOs"
          value={String(stats.total)}
          description={`${stats.premium} on Premium plan`}
        />
        <StatCard
          label="Active HMOs"
          value={String(stats.activeCount)}
          description={`${stats.total - stats.activeCount} trial, past due, or inactive`}
        />
        <StatCard
          label="Network Providers"
          value={stats.totalProviders.toLocaleString()}
          description={`${stats.totalMembers.toLocaleString()} covered members`}
        />
        <StatCard
          label="Monthly SaaS Revenue"
          value={NGN(stats.totalRevenue)}
          description="Recurring HMO platform billing"
        />
      </section>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by HMO name or contact email"
                className="pl-8"
                aria-label="Search HMOs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[165px]" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[ALL, "Active", "Trial", "Past Due", "Inactive", "Churned"].map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === ALL ? "All statuses" : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger className="w-[150px]" aria-label="Filter by plan">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[ALL, "PREMIUM", "FREE"].map((p) => (
                  <SelectItem key={p} value={p}>
                    {p === ALL ? "All plans" : p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 overflow-x-auto">
            {isLoading ? (
              <div className="space-y-3 py-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>HMO</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Members</TableHead>
                    <TableHead className="text-right">Clinics</TableHead>
                    <TableHead className="text-right">Latency</TableHead>
                    <TableHead className="text-right">Monthly Revenue</TableHead>
                    <TableHead>Active</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((h) => {
                    const isActive = h.status === "Active";
                    return (
                      <TableRow key={h.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                            <div>
                              <p className="font-medium text-foreground">{h.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {h.contact || "No contact email"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={h.plan === "PREMIUM" ? "default" : "secondary"}>
                            {h.plan}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={h.status} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {h.members.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1.5 px-2 tabular-nums text-primary"
                            onClick={() => setClinicsHmo(h)}
                          >
                            <Building2 className="h-3.5 w-3.5" />
                            {h.networkProviders.toLocaleString()}
                          </Button>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                          {h.authorizationLatencyMins}m
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {NGN(h.monthlyRevenue)}
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={isActive}
                            disabled={toggleMutation.isPending}
                            aria-label={`Toggle ${h.name} active`}
                            onCheckedChange={(checked) =>
                              toggleMutation.mutate({ hmo: h, active: checked })
                            }
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setClinicsHmo(h)}
                              title="View accepting clinics"
                            >
                              Clinics
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(h)}
                              aria-label={`Edit ${h.name}`}
                            >
                              <Edit3 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => setDeleteTarget(h)}
                              aria-label={`Delete ${h.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                        No HMOs match these filters.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filtered.length} of {hmos.length} HMOs
          </p>
        </CardContent>
      </Card>

      {/* Add / Edit HMO Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{isNew ? "Add HMO account" : `Edit ${editing?.name}`}</DialogTitle>
            <DialogDescription>
              Configure HMO plan tier, operational status, and network coverage metrics.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="hmo-name">HMO name</Label>
                  <Input
                    id="hmo-name"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    placeholder="e.g. Hygeia HMO"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="hmo-plan">Plan tier</Label>
                  <Select
                    value={editing.plan}
                    onValueChange={(v) => setEditing({ ...editing, plan: v as HmoPlan })}
                  >
                    <SelectTrigger id="hmo-plan">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FREE">FREE</SelectItem>
                      <SelectItem value="PREMIUM">PREMIUM</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="hmo-status">Status</Label>
                  <Select
                    value={editing.status}
                    onValueChange={(v) =>
                      setEditing({ ...editing, status: v as ManagedHmoStatus })
                    }
                  >
                    <SelectTrigger id="hmo-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["Active", "Trial", "Past Due", "Inactive", "Churned"].map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="hmo-contact">Contact email</Label>
                  <Input
                    id="hmo-contact"
                    type="email"
                    value={editing.contact}
                    onChange={(e) => setEditing({ ...editing, contact: e.target.value })}
                    placeholder="partnerships@hmo.ng"
                  />
                </div>
                <div>
                  <Label htmlFor="hmo-members">Enrolled members</Label>
                  <Input
                    id="hmo-members"
                    type="number"
                    min={0}
                    value={editing.members}
                    onChange={(e) => setEditing({ ...editing, members: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label htmlFor="hmo-providers">Network providers</Label>
                  <Input
                    id="hmo-providers"
                    type="number"
                    min={0}
                    value={editing.networkProviders}
                    onChange={(e) =>
                      setEditing({ ...editing, networkProviders: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="hmo-revenue">Monthly revenue (₦)</Label>
                  <Input
                    id="hmo-revenue"
                    type="number"
                    min={0}
                    value={editing.monthlyRevenue}
                    onChange={(e) =>
                      setEditing({ ...editing, monthlyRevenue: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="hmo-latency">Auth latency (mins)</Label>
                  <Input
                    id="hmo-latency"
                    type="number"
                    min={0}
                    value={editing.authorizationLatencyMins}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        authorizationLatencyMins: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="hmo-renewal">Renewal date</Label>
                  <Input
                    id="hmo-renewal"
                    type="date"
                    value={editing.renewalDate}
                    onChange={(e) => setEditing({ ...editing, renewalDate: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "Saving..." : isNew ? "Create HMO" : "Save changes"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Accepting Clinics Dialog */}
      <Dialog open={Boolean(clinicsHmo)} onOpenChange={(open) => !open && setClinicsHmo(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Clinics accepting {clinicsHmo?.name}
            </DialogTitle>
            <DialogDescription>
              Verified and matched provider facilities connected to this HMO desk.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {clinicsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-16 w-full" />
                ))}
              </div>
            ) : acceptingClinics.length > 0 ? (
              acceptingClinics.map((clinic) => (
                <div
                  key={clinic.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      {clinic.id.startsWith("PRV-") ? (
                        <Link
                          to={`/providers/${clinic.id}`}
                          className="text-sm font-medium text-foreground hover:text-primary"
                          onClick={() => setClinicsHmo(null)}
                        >
                          {clinic.name}
                        </Link>
                      ) : (
                        <span className="text-sm font-medium text-foreground">{clinic.name}</span>
                      )}
                      <StatusBadge status={clinic.verification ?? "Unknown"} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {clinic.type}
                      {clinic.city || clinic.state
                        ? ` · ${[clinic.city, clinic.state].filter(Boolean).join(", ")}`
                        : clinic.address
                          ? ` · ${clinic.address}`
                          : ""}
                    </p>
                    {clinic.plans.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {clinic.plans.map((plan: string) => (
                          <Badge key={plan} variant="outline" className="text-[11px]">
                            {plan}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <StatusBadge status={clinic.matchStatus} />
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-dashed border-border py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  No mapped clinics found yet for {clinicsHmo?.name}.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClinicsHmo(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete HMO account</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove &ldquo;{deleteTarget?.name}&rdquo;? Clinics linked to
              this HMO will lose their direct matching record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete HMO"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
