import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, MessageSquare, Send, Star, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, LoadingBlock, PageHeading } from "@/components/provider/ui-bits";
import { useProvider } from "@/lib/provider-store";
import { getClinicReviews, submitProviderReply } from "@/lib/supabase-services";

interface ClinicReview {
  id: string | number;
  clinic_id: number;
  patient_id: string | null;
  author_name: string | null;
  rating: number | null;
  staff_friendliness_rating: number | null;
  wait_time_rating: number | null;
  quality_of_care_rating: number | null;
  facility_cleanliness_rating: number | null;
  review_text: string | null;
  review_date: string | null;
  created_at?: string | null;
  is_verified: boolean | null;
  provider_reply: string | null;
  provider_reply_date: string | null;
}

const SUB_RATING_FIELDS: {
  key: keyof Pick<
    ClinicReview,
    | "staff_friendliness_rating"
    | "wait_time_rating"
    | "quality_of_care_rating"
    | "facility_cleanliness_rating"
  >;
  label: string;
}[] = [
  { key: "staff_friendliness_rating", label: "Staff Friendliness" },
  { key: "wait_time_rating", label: "Wait Time" },
  { key: "quality_of_care_rating", label: "Quality of Care" },
  { key: "facility_cleanliness_rating", label: "Facility Cleanliness" },
];

function computeAverage(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function formatReviewDate(value: string | null | undefined): string {
  if (!value) return "—";
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function StarRating({ rating, size = "sm" }: { rating: number; size?: "sm" | "md" }) {
  const iconSize = size === "md" ? "size-5" : "size-4";
  const rounded = Math.round(rating);
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconSize} ${
            star <= rounded ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
          }`}
        />
      ))}
    </div>
  );
}

export default function ReviewsPage() {
  const { hospital } = useProvider();
  const [reviews, setReviews] = useState<ClinicReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [replyingToId, setReplyingToId] = useState<string | number | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [submittingId, setSubmittingId] = useState<string | number | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await getClinicReviews();
        if (active) {
          setReviews(data as ClinicReview[]);
        }
      } catch (err) {
        if (active) {
          const message = err instanceof Error ? err.message : "Failed to load reviews";
          setError(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    const overall = computeAverage(reviews.map((r) => r.rating));
    const breakdown = SUB_RATING_FIELDS.map((field) => ({
      ...field,
      average: computeAverage(reviews.map((r) => r[field.key])),
    }));
    const repliedCount = reviews.filter((r) => Boolean(r.provider_reply?.trim())).length;
    return { overall, breakdown, repliedCount };
  }, [reviews]);

  const openReplyBox = (review: ClinicReview) => {
    setReplyingToId(review.id);
    setReplyDraft(review.provider_reply ?? "");
  };

  const closeReplyBox = () => {
    setReplyingToId(null);
    setReplyDraft("");
  };

  const handleSubmitReply = async (reviewId: string | number) => {
    const trimmed = replyDraft.trim();
    if (!trimmed) {
      toast.error("Please enter a reply before submitting");
      return;
    }

    try {
      setSubmittingId(reviewId);
      const updated = (await submitProviderReply(reviewId, trimmed)) as ClinicReview;
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                provider_reply: updated?.provider_reply ?? trimmed,
                provider_reply_date: updated?.provider_reply_date ?? new Date().toISOString(),
              }
            : r,
        ),
      );
      toast.success("Reply published");
      closeReplyBox();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save reply";
      toast.error(message);
    } finally {
      setSubmittingId(null);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeading
          title="Reviews & Reputation"
          description="Monitor patient feedback and respond to reviews for your facility."
        />
        <LoadingBlock label="Loading clinic reviews" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Reviews & Reputation"
        description={
          hospital
            ? `Patient ratings and verified feedback for ${hospital.name}.`
            : "Monitor patient feedback and respond to reviews for your facility."
        }
      />

      {error ? (
        <Card className="border-destructive/40">
          <CardContent className="py-6 text-sm text-destructive">{error}</CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Overall Rating</CardTitle>
            <CardDescription>
              Based on {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline gap-3">
              <span className="num text-4xl font-bold tracking-tight">
                {summary.overall !== null ? summary.overall.toFixed(1) : "—"}
              </span>
              <span className="text-sm text-muted-foreground">/ 5.0</span>
            </div>
            {summary.overall !== null ? <StarRating rating={summary.overall} size="md" /> : null}
            <p className="text-xs text-muted-foreground">
              {summary.repliedCount} of {reviews.length} reviews replied to
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Category Breakdown</CardTitle>
            <CardDescription>Average sub-ratings across patient visits</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {summary.breakdown.map((item) => (
              <div key={item.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{item.label}</span>
                  <span className="num font-semibold text-foreground">
                    {item.average !== null ? item.average.toFixed(1) : "—"}
                    <span className="text-xs font-normal text-muted-foreground"> / 5</span>
                  </span>
                </div>
                <Progress value={item.average !== null ? (item.average / 5) * 100 : 0} className="h-2" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {reviews.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <EmptyState
              icon={Star}
              title="No patient reviews yet"
              description="Reviews submitted by patients after their visits will appear here."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => {
            const isReplying = replyingToId === review.id;
            const isSubmitting = submittingId === review.id;
            const ratingValue = typeof review.rating === "number" ? review.rating : 0;

            return (
              <Card key={review.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">
                          {review.author_name || "Anonymous Patient"}
                        </CardTitle>
                        {review.is_verified ? (
                          <Badge variant="secondary" className="gap-1 font-medium">
                            <CheckCircle2 className="size-3 text-emerald-600" />
                            Verified Visit
                          </Badge>
                        ) : null}
                      </div>
                      <CardDescription>{formatReviewDate(review.review_date || review.created_at)}</CardDescription>
                    </div>

                    <div className="flex items-center gap-2">
                      <StarRating rating={ratingValue} />
                      <span className="num text-sm font-semibold">{ratingValue.toFixed(1)}</span>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-foreground">
                    {review.review_text || "No written comment provided."}
                  </p>

                  <div className="grid gap-2 rounded-lg bg-muted/40 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    {SUB_RATING_FIELDS.map((field) => {
                      const val = review[field.key];
                      return (
                        <div key={field.key} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground">{field.label}</span>
                          <span className="num font-semibold text-foreground">
                            {typeof val === "number" ? `${val.toFixed(1)} / 5` : "—"}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {review.provider_reply && !isReplying ? (
                    <div className="rounded-lg border border-border bg-muted/25 p-4">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                          Provider Response
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatReviewDate(review.provider_reply_date)}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-foreground">
                        {review.provider_reply}
                      </p>
                    </div>
                  ) : null}

                  {isReplying ? (
                    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                      <Textarea
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Write a thoughtful, professional response to this patient..."
                        rows={3}
                        disabled={isSubmitting}
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={closeReplyBox}
                          disabled={isSubmitting}
                        >
                          <X className="size-3.5" />
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleSubmitReply(review.id)}
                          disabled={isSubmitting}
                        >
                          <Send className="size-3.5" />
                          {isSubmitting ? "Submitting..." : "Submit Reply"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openReplyBox(review)}
                      >
                        <MessageSquare className="size-3.5" />
                        {review.provider_reply ? "Edit Reply" : "Reply"}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
