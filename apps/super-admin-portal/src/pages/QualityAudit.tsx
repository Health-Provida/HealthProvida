import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { fetchProviders, insertAdminAction } from "@/lib/supabase-queries";

function band(score: number) {
  if (score >= 85) return { label: "Excellent", tone: "text-success" };
  if (score >= 70) return { label: "Acceptable", tone: "text-info" };
  if (score >= 55) return { label: "Watchlist", tone: "text-warning-foreground" };
  return { label: "Critical", tone: "text-destructive" };
}

export default function QualityAudit() {
  const queryClient = useQueryClient();
  const { user, fullName } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["providers"],
    queryFn: fetchProviders,
  });

  const providers = data ?? [];
  const ranked = [...providers].sort((a, b) => a.auditScore - b.auditScore);
  const assessed = providers.filter(p => p.lastAuditedAt);
  const average = assessed.length
    ? Math.round(assessed.reduce((sum, p) => sum + p.auditScore, 0) / assessed.length)
    : 0;
  const atRisk = assessed.filter((p) => p.auditScore < 70);

  const scheduleAuditMutation = useMutation({
    mutationFn: () =>
      insertAdminAction({
        timestamp: new Date().toISOString(),
        admin: fullName || user?.email || "Super Admin",
        action: "Scheduled quality audit cycle",
        entity: "Quality Audit",
        entityId: `${providers.length} facilities`,
        previousStatus: "Scheduled",
        newStatus: "Active",
        device: typeof navigator !== "undefined" ? navigator.userAgent : "Web Console",
        details: `Scheduled 90-day quality audit cycle covering ${providers.length} facilities (${atRisk.length} below threshold).`,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["adminActions"] });
      toast.success(`Audit cycle scheduled for ${providers.length} facilities`);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to schedule audit cycle",
      );
    },
  });

  return (
    <>
      <PageHeader
        title="Quality audit"
        description="Composite score from facility photographs, documentation currency, patient ratings and encounter wait times."
        actions={
          <Button
            variant="outline"
            disabled={isLoading || scheduleAuditMutation.isPending}
            onClick={() => scheduleAuditMutation.mutate()}
          >
            {scheduleAuditMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Schedule audit cycle
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx}>
              <CardContent className="space-y-3 p-4">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-2.5 w-full" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Network average</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{average} / 100</p>
                <Progress value={average} className="mt-3" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Facilities below threshold</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{atRisk.length}</p>
                <p className="mt-2 text-xs text-muted-foreground">Score under 70 triggers a re-audit</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Audited facilities</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{providers.length}</p>
                <p className="mt-2 text-xs text-muted-foreground">Rolling 90-day audit window</p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Facilities ranked by audit score</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Facility</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Audit score</TableHead>
                  <TableHead>Band</TableHead>
                  <TableHead className="text-right">Rating</TableHead>
                  <TableHead className="text-right">Wait signal</TableHead>
                  <TableHead>Last audited</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <Skeleton className="h-4 w-44" />
                        <Skeleton className="mt-1 h-3 w-28" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-16 rounded-full" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-4 w-8" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-20" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-4 w-8" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-4 w-20" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-24" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  ranked.map((p) => {
                    const b = p.lastAuditedAt ? band(p.auditScore) : {label:"Awaiting audit",tone:"text-muted-foreground"};
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <Link
                            to={`/providers/${p.id}`}
                            className="font-medium hover:text-primary"
                          >
                            {p.name}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {p.city}, {p.state}
                          </p>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={p.status} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{p.lastAuditedAt ? p.auditScore : "—"}</TableCell>
                        <TableCell className={`text-sm font-medium ${b.tone}`}>{b.label}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.averageRating.toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.reviewCount} reviews
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {p.lastAuditedAt || "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
