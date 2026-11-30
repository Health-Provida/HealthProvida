import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { fetchAdminActions } from "@/lib/supabase-queries";
import { adminActions as mockActions } from "@/lib/mock-data";
import type { AdminAction } from "@/lib/types";

const PAGE_SIZE = 20;

async function fetchAuditLog(
  page: number,
  filters: { action?: string; admin?: string; dateFrom?: string; dateTo?: string },
): Promise<{ data: AdminAction[]; count: number }> {
  if (!supabase) {
    // fallback to mock
    const filtered = mockActions.filter((a) => {
      if (filters.action && !a.action.toLowerCase().includes(filters.action.toLowerCase()))
        return false;
      if (filters.admin && !a.admin.toLowerCase().includes(filters.admin.toLowerCase()))
        return false;
      return true;
    });
    return {
      data: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      count: filtered.length,
    };
  }

  let query = supabase
    .from("admin_audit_log")
    .select("*", { count: "exact" })
    .order("logged_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (filters.action) {
    query = query.ilike("action", `%${filters.action}%`);
  }
  if (filters.admin) {
    query = query.ilike("admin", `%${filters.admin}%`);
  }
  if (filters.dateFrom) {
    query = query.gte("logged_at", filters.dateFrom);
  }
  if (filters.dateTo) {
    query = query.lte("logged_at", `${filters.dateTo}T23:59:59`);
  }

  const { data, error, count } = await query;
  if (error) {
    console.error("fetchAuditLog:", error.message);
    return { data: [], count: 0 };
  }
  return { data: (data ?? []) as AdminAction[], count: count ?? 0 };
}

function entityColor(entity: string): string {
  if (entity.includes("Provider")) return "default";
  if (entity.includes("Tariff")) return "secondary";
  if (entity.includes("Campaign") || entity.includes("Sponsored")) return "outline";
  if (entity.includes("HMO")) return "default";
  return "secondary";
}

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [adminFilter, setAdminFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const filters = { action: actionFilter, admin: adminFilter, dateFrom, dateTo };

  const { data: result, isLoading } = useQuery({
    queryKey: ["audit-log", page, filters],
    queryFn: () => fetchAuditLog(page, filters),
  });

  const logs = result?.data ?? [];
  const totalCount = result?.count ?? 0;
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        description="All administrative actions tracked across the platform"
      />

      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Filter by action type…"
            className="pl-9"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Input
          placeholder="Filter by admin name…"
          className="lg:w-[200px]"
          value={adminFilter}
          onChange={(e) => {
            setAdminFilter(e.target.value);
            setPage(1);
          }}
        />
        <Input
          type="date"
          className="lg:w-[160px]"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
        />
        <Input
          type="date"
          className="lg:w-[160px]"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Timestamp</TableHead>
              <TableHead>Admin</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Change</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Loading audit log…
                </TableCell>
              </TableRow>
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  No log entries found
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {log.timestamp}
                  </TableCell>
                  <TableCell className="font-medium">{log.admin}</TableCell>
                  <TableCell className="text-sm">{log.action}</TableCell>
                  <TableCell>
                    <Badge variant={entityColor(log.entity) as any}>
                      {log.entity}
                    </Badge>
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      {log.entityId}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {log.previousStatus !== "—" && (
                      <span className="text-muted-foreground">
                        {log.previousStatus} → {log.newStatus}
                      </span>
                    )}
                    {log.previousStatus === "—" && (
                      <span className="text-muted-foreground">{log.newStatus}</span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[300px] truncate text-xs text-muted-foreground">
                    {log.details}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount} entries
          </p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
