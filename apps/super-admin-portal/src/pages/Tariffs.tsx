import { Loader2, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NGN, tariffs as seedTariffs } from "@/lib/mock-data";
import { fetchTariffs, upsertTariff } from "@/lib/supabase-queries";
import type { Region, Tariff, TariffCategory, TariffStatus } from "@/lib/types";

const ALL = "All";
const CATEGORIES: TariffCategory[] = ["Consultation", "Laboratory", "Procedures"];
const REGIONS: Region[] = [
  "South-West",
  "South-South",
  "South-East",
  "North-Central",
  "North-West",
  "North-East",
];
const STATUSES: TariffStatus[] = ["Active", "Draft", "Under Review", "Retired"];

export default function Tariffs() {
  const queryClient = useQueryClient();
  const [localRows, setLocalRows] = useState<Tariff[] | null>(null);
  const [category, setCategory] = useState<string>(ALL);
  const [region, setRegion] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Tariff | null>(null);
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["tariffs"],
    queryFn: fetchTariffs,
  });

  const baseRows = data && data.length > 0 ? data : seedTariffs;
  const rows = localRows ?? baseRows;

  const regions = useMemo(
    () => [ALL, ...Array.from(new Set(rows.map((t) => t.region))).sort()],
    [rows],
  );

  const filtered = rows.filter(
    (t) =>
      (category === ALL || t.category === category) &&
      (region === ALL || t.region === region) &&
      (!query.trim() ||
        t.service.toLowerCase().includes(query.toLowerCase()) ||
        t.code.toLowerCase().includes(query.toLowerCase())),
  );

  const saveMutation = useMutation({
    mutationFn: (tariff: Tariff) => upsertTariff(tariff),
    onSuccess: (saved, submitted) => {
      if (!saved) {
        // Local fallback update when Supabase is unavailable or unseeded
        setLocalRows((prev) => {
          const current = prev ?? baseRows;
          const exists = current.some((t) => t.id === submitted.id);
          return exists
            ? current.map((t) => (t.id === submitted.id ? submitted : t))
            : [submitted, ...current];
        });
      }
      void queryClient.invalidateQueries({ queryKey: ["tariffs"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
      setOpen(false);
      toast.success(`${submitted.service} saved`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save tariff");
    },
  });

  const startNew = () => {
    setEditing({
      id: `TRF-${String(rows.length + 1).padStart(3, "0")}`,
      service: "",
      code: "",
      category: "Consultation",
      region: "South-West",
      state: "Lagos",
      benchmark: 0,
      min: 0,
      max: 0,
      status: "Draft",
      effectiveDate: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: "Super Admin",
      providersUsing: 0,
      history: [],
    });
    setOpen(true);
  };

  const save = () => {
    if (!editing) return;
    if (!editing.service.trim() || !editing.code.trim()) {
      toast.error("Service name and code are required");
      return;
    }
    if (editing.min > editing.benchmark || editing.benchmark > editing.max) {
      toast.error("Benchmark must sit between the minimum and maximum price");
      return;
    }
    saveMutation.mutate(editing);
  };

  return (
    <>
      <PageHeader
        title="Tariff management"
        description="Benchmark pricing per service and region. Providers listing outside the min/max band are flagged for review."
        actions={
          <Button onClick={startNew}>
            <Plus className="mr-2 h-4 w-4" /> New tariff
          </Button>
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search service or code"
              className="min-w-[220px] flex-1"
              aria-label="Search tariffs"
            />
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-[170px]" aria-label="Filter by category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[ALL, ...CATEGORIES].map((c) => (
                  <SelectItem key={c} value={c}>
                    {c === ALL ? "All categories" : c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={region} onValueChange={setRegion}>
              <SelectTrigger className="w-[170px]" aria-label="Filter by region">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {regions.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r === ALL ? "All regions" : r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead className="text-right">Benchmark</TableHead>
                  <TableHead className="text-right">Range</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Providers</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <Skeleton className="h-4 w-48" />
                        <Skeleton className="mt-1 h-3 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-28" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-4 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-16 rounded-full" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-4 w-10" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-8 w-12" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <>
                    {filtered.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell>
                          <p className="font-medium">{t.service}</p>
                          <p className="text-xs text-muted-foreground">{t.code}</p>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{t.category}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {t.region} · {t.state}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{NGN(t.benchmark)}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                          {NGN(t.min, true)} – {NGN(t.max, true)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={t.status} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{t.providersUsing}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(t);
                              setOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {filtered.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="py-10 text-center text-sm text-muted-foreground">
                          No tariffs match these filters.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing && rows.some((t) => t.id === editing.id) ? "Edit tariff" : "New tariff"}
            </DialogTitle>
            <DialogDescription>
              Benchmarks guide provider pricing and power out-of-band alerts.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="service">Service</Label>
                <Input
                  id="service"
                  value={editing.service}
                  onChange={(e) => setEditing({ ...editing, service: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="code">Service code</Label>
                <Input
                  id="code"
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="category">Category</Label>
                <Select
                  value={editing.category}
                  onValueChange={(value) =>
                    setEditing({ ...editing, category: value as TariffCategory })
                  }
                >
                  <SelectTrigger id="category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="region">Region</Label>
                <Select
                  value={editing.region}
                  onValueChange={(value) =>
                    setEditing({ ...editing, region: value as Region })
                  }
                >
                  <SelectTrigger id="region">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REGIONS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="state">State</Label>
                <Input
                  id="state"
                  value={editing.state}
                  onChange={(e) => setEditing({ ...editing, state: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="min">Minimum (₦)</Label>
                <Input
                  id="min"
                  type="number"
                  value={editing.min}
                  onChange={(e) => setEditing({ ...editing, min: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label htmlFor="benchmark">Benchmark (₦)</Label>
                <Input
                  id="benchmark"
                  type="number"
                  value={editing.benchmark}
                  onChange={(e) => setEditing({ ...editing, benchmark: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label htmlFor="max">Maximum (₦)</Label>
                <Input
                  id="max"
                  type="number"
                  value={editing.max}
                  onChange={(e) => setEditing({ ...editing, max: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label htmlFor="status">Status</Label>
                <Select
                  value={editing.status}
                  onValueChange={(value) =>
                    setEditing({ ...editing, status: value as TariffStatus })
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="effective">Effective date</Label>
                <Input
                  id="effective"
                  type="date"
                  value={editing.effectiveDate}
                  onChange={(e) => setEditing({ ...editing, effectiveDate: e.target.value })}
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save tariff"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
