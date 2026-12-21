import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Star,
  MessageSquareWarning,
  CheckCircle2,
  XCircle,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

interface Review {
  id: string;
  clinic_id: number;
  clinic_name?: string;
  patient_ref: string;
  rating: number;
  friendliness?: number;
  wait_time?: number;
  care_quality?: number;
  cleanliness?: number;
  comment: string;
  status: string;
  created_at: string;
  admin_note?: string;
}

async function fetchReviews(statusFilter?: string): Promise<Review[]> {
  if (!supabase) throw new Error("Database unavailable");
  let query = supabase
    .from("reviews")
    .select("*, patient_ref:author_name,comment:review_text,friendliness:staff_friendliness_rating,wait_time:wait_time_rating,care_quality:quality_of_care_rating,cleanliness:facility_cleanliness_rating,clinics(practitioner_name)")
    .order("created_at", { ascending: false });
  if (statusFilter && statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }
  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((r: any) => ({
    ...r,
    clinic_name: r.clinics?.practitioner_name ?? "Unknown Clinic",
  }));
}

async function moderateReview(
  reviewId: string,
  action: "approved" | "rejected" | "deleted",
  adminNote?: string,
) {
  if (!supabase) throw new Error("Database unavailable");
  if (action === "deleted") {
    const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
    if (error) throw new Error(error.message);
    return null;
  }
  const { data, error } = await supabase
    .from("reviews")
    .update({
      status: action,
      admin_note: adminNote,
      updated_at: new Date().toISOString(),
    })
    .eq("id", reviewId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`h-3.5 w-3.5 ${s <= rating ? "fill-foreground text-foreground" : "text-muted-foreground/30"}`}
        />
      ))}
      <span className="ml-1 text-sm text-muted-foreground">{rating.toFixed(1)}</span>
    </div>
  );
}

export default function ReviewModeration() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("flagged");
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [adminNote, setAdminNote] = useState("");

  const queryClient = useQueryClient();

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["admin-reviews", statusFilter],
    queryFn: () => fetchReviews(statusFilter),
  });

  const mutation = useMutation({
    mutationFn: ({
      reviewId,
      action,
      note,
    }: {
      reviewId: string;
      action: "approved" | "rejected" | "deleted";
      note?: string;
    }) => moderateReview(reviewId, action, note),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin-reviews"] });
      toast.success(
        variables.action === "deleted"
          ? "Review deleted"
          : `Review ${variables.action}`,
      );
      setSelectedReview(null);
      setAdminNote("");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = reviews.filter(
    (r) =>
      !search ||
      r.clinic_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.comment?.toLowerCase().includes(search.toLowerCase()) ||
      r.patient_ref?.toLowerCase().includes(search.toLowerCase()),
  );

  const pendingCount = reviews.filter((r) => r.status === "pending" || r.status === "flagged").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review Moderation"
        description="Review and moderate patient reviews across the platform"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Reviews" value={reviews.length} icon={Star} />
        <StatCard
          label="Pending / Flagged"
          value={pendingCount}
          icon={MessageSquareWarning}
        />
        <StatCard
          label="Approved"
          value={reviews.filter((r) => r.status === "approved").length}
          icon={CheckCircle2}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by clinic, patient or comment…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="flagged">Flagged</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Clinic</TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Comment</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  Loading reviews…
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  No reviews found
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((review) => (
                <TableRow key={review.id}>
                  <TableCell className="font-medium max-w-[160px] truncate">
                    {review.clinic_name}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {review.patient_ref}
                  </TableCell>
                  <TableCell>
                    <StarRating rating={review.rating} />
                  </TableCell>
                  <TableCell className="max-w-[280px] truncate text-sm text-muted-foreground">
                    {review.comment}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={review.status} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(review.created_at).toLocaleDateString("en-NG", {
                      day: "numeric",
                      month: "short",
                    })}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedReview(review);
                          setAdminNote(review.admin_note ?? "");
                        }}
                      >
                        Review
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!selectedReview} onOpenChange={() => setSelectedReview(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Moderate Review</DialogTitle>
            <DialogDescription>
              {selectedReview?.clinic_name} — {selectedReview?.patient_ref}
            </DialogDescription>
          </DialogHeader>
          {selectedReview && (
            <div className="space-y-4 py-2">
              <div>
                <StarRating rating={selectedReview.rating} />
                {(selectedReview.friendliness || selectedReview.care_quality) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedReview.friendliness != null && (
                      <Badge variant="outline">Friendliness: {selectedReview.friendliness}</Badge>
                    )}
                    {selectedReview.wait_time != null && (
                      <Badge variant="outline">Wait Time: {selectedReview.wait_time}</Badge>
                    )}
                    {selectedReview.care_quality != null && (
                      <Badge variant="outline">Care Quality: {selectedReview.care_quality}</Badge>
                    )}
                    {selectedReview.cleanliness != null && (
                      <Badge variant="outline">Cleanliness: {selectedReview.cleanliness}</Badge>
                    )}
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-muted/50 p-3 text-sm">
                {selectedReview.comment}
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Admin note (optional)</label>
                <Textarea
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Reason for action…"
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (selectedReview) {
                  mutation.mutate({
                    reviewId: selectedReview.id,
                    action: "deleted",
                  });
                }
              }}
              disabled={mutation.isPending}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (selectedReview) {
                  mutation.mutate({
                    reviewId: selectedReview.id,
                    action: "rejected",
                    note: adminNote,
                  });
                }
              }}
              disabled={mutation.isPending}
            >
              <XCircle className="mr-1.5 h-3.5 w-3.5" />
              Reject
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (selectedReview) {
                  mutation.mutate({
                    reviewId: selectedReview.id,
                    action: "approved",
                    note: adminNote,
                  });
                }
              }}
              disabled={mutation.isPending}
            >
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
