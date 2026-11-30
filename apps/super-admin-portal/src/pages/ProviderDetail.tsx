import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Ban, Check, Eye, EyeOff, Loader2, ShieldCheck, Star, X } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { providers as mockProviders } from "@/lib/mock-data";
import {
  fetchProviderById,
  updateProviderStatus,
  updateProviderVerification,
  updateProviderVisibility,
} from "@/lib/supabase-queries";
import type { PhotoStatus, Provider, ProviderStatus, VerificationStatus, Visibility } from "@/lib/types";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground">{value}</p>
    </div>
  );
}

export default function ProviderDetail() {
  const { providerId } = useParams<{ providerId: string }>();
  const queryClient = useQueryClient();
  const [localPatch, setLocalPatch] = useState<Partial<Provider>>({});
  const [photoStatuses, setPhotoStatuses] = useState<Record<string, PhotoStatus>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["provider", providerId],
    queryFn: () => fetchProviderById(providerId!),
    enabled: !!providerId,
  });

  const baseProvider =
    data ?? mockProviders.find((p) => p.id === providerId) ?? null;

  const provider: Provider | null = baseProvider
    ? { ...baseProvider, ...localPatch }
    : null;

  const invalidateProviderQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["provider", providerId] });
    void queryClient.invalidateQueries({ queryKey: ["providers"] });
    void queryClient.invalidateQueries({ queryKey: ["pendingProviders"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
  };

  const verificationMutation = useMutation({
    mutationFn: ({
      id,
      verification,
    }: {
      id: string;
      verification: VerificationStatus;
    }) => updateProviderVerification(id, verification),
    onSuccess: (updated, vars) => {
      setLocalPatch((prev) => ({
        ...prev,
        verification: updated?.verification ?? vars.verification,
      }));
      invalidateProviderQueries();
      toast.success(`${provider?.name ?? "Provider"} marked as ${vars.verification}`);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to update verification status",
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ProviderStatus }) =>
      updateProviderStatus(id, status),
    onSuccess: (updated, vars) => {
      setLocalPatch((prev) => ({
        ...prev,
        status: updated?.status ?? vars.status,
      }));
      invalidateProviderQueries();
      toast.success(`${provider?.name ?? "Provider"} status set to ${vars.status}`);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to update provider status",
      );
    },
  });

  const visibilityMutation = useMutation({
    mutationFn: ({ id, visibility }: { id: string; visibility: Visibility }) =>
      updateProviderVisibility(id, visibility),
    onSuccess: (updated, vars) => {
      setLocalPatch((prev) => ({
        ...prev,
        visibility: updated?.visibility ?? vars.visibility,
      }));
      invalidateProviderQueries();
      toast.success(
        vars.visibility === "Hidden"
          ? `${provider?.name ?? "Provider"} hidden from public search`
          : `${provider?.name ?? "Provider"} is now publicly visible`,
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to update listing visibility",
      );
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-32" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-7 w-72" />
            <Skeleton className="h-4 w-96" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-36" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardContent className="p-6 space-y-4">
              <Skeleton className="h-10 w-80" />
              <Skeleton className="h-48 w-full" />
            </CardContent>
          </Card>
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 space-y-3">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (!provider) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-sm text-muted-foreground">
            This facility no longer exists in the directory.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/providers">Back to hospitals & clinics</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isHidden = provider.visibility === "Hidden";
  const isSuspended = provider.status === "Suspended";
  const isVerified = provider.verification === "Verified";

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link to="/providers">
          <ArrowLeft className="mr-2 h-4 w-4" /> All facilities
        </Link>
      </Button>

      <PageHeader
        title={provider.name}
        description={`${provider.type} · ${provider.address}`}
        actions={
          <>
            <Button
              variant="outline"
              disabled={visibilityMutation.isPending}
              onClick={() =>
                visibilityMutation.mutate({
                  id: provider.id,
                  visibility: isHidden ? "Public" : "Hidden",
                })
              }
            >
              {visibilityMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : isHidden ? (
                <Eye className="mr-2 h-4 w-4" />
              ) : (
                <EyeOff className="mr-2 h-4 w-4" />
              )}
              {isHidden ? "Show listing" : "Hide listing"}
            </Button>
            <Button
              variant={isSuspended ? "outline" : "destructive"}
              disabled={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({
                  id: provider.id,
                  status: isSuspended ? "Active" : "Suspended",
                })
              }
            >
              {statusMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : isSuspended ? (
                <ShieldCheck className="mr-2 h-4 w-4" />
              ) : (
                <Ban className="mr-2 h-4 w-4" />
              )}
              {isSuspended ? "Reactivate" : "Suspend"}
            </Button>
            <Button
              disabled={verificationMutation.isPending || isVerified}
              onClick={() =>
                verificationMutation.mutate({
                  id: provider.id,
                  verification: "Verified",
                })
              }
            >
              {verificationMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-2 h-4 w-4" />
              )}
              {isVerified ? "Verified" : "Approve provider"}
            </Button>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <StatusBadge status={provider.status} />
        <StatusBadge status={provider.verification} />
        <StatusBadge status={provider.visibility} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="p-0">
            <Tabs defaultValue="profile">
              <div className="border-b border-border px-4 pt-4">
                <TabsList>
                  <TabsTrigger value="profile">Profile</TabsTrigger>
                  <TabsTrigger value="photos">Photographs</TabsTrigger>
                  <TabsTrigger value="hmos">HMO matching</TabsTrigger>
                  <TabsTrigger value="reviews">Reviews</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="profile" className="m-0 space-y-4 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Facility ID" value={provider.id} />
                  <Field label="Region" value={`${provider.region} · ${provider.state}`} />
                  <Field label="Phone" value={provider.phone || "—"} />
                  <Field label="Email" value={provider.email || "—"} />
                  <Field label="Date added" value={provider.dateAdded || "—"} />
                  <Field label="Submitted for verification" value={provider.submittedAt || "—"} />
                </div>
                <Separator />
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Specialties</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {provider.specialties.length > 0 ? (
                      provider.specialties.map((s) => (
                        <span
                          key={s}
                          className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">No specialties listed</span>
                    )}
                  </div>
                </div>
                {provider.adminComments ? (
                  <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                    {provider.adminComments}
                  </p>
                ) : null}
                {provider.rejectionReason ? (
                  <p className="rounded-md border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
                    {provider.rejectionReason}
                  </p>
                ) : null}
              </TabsContent>

              <TabsContent value="photos" className="m-0 space-y-3 p-4">
                {provider.photos.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No facility photographs uploaded yet.
                  </p>
                ) : (
                  provider.photos.map((photo) => {
                    const currentPhotoStatus = photoStatuses[photo.id] ?? photo.status;
                    return (
                      <div
                        key={photo.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
                      >
                        <div>
                          <p className="text-sm font-medium">{photo.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {photo.category} · uploaded {photo.uploadedAt}
                            {photo.note ? ` · ${photo.note}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={currentPhotoStatus} />
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Approve ${photo.label}`}
                            onClick={() => {
                              setPhotoStatuses((prev) => ({ ...prev, [photo.id]: "Approved" }));
                              toast.success(`${photo.label} approved`);
                            }}
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Reject ${photo.label}`}
                            onClick={() => {
                              setPhotoStatuses((prev) => ({ ...prev, [photo.id]: "Rejected" }));
                              toast.error(`${photo.label} rejected — retake requested`);
                            }}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </TabsContent>

              <TabsContent value="hmos" className="m-0 space-y-3 p-4">
                {provider.hmoMatches.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No HMO matching records found.
                  </p>
                ) : (
                  provider.hmoMatches.map((m) => (
                    <div
                      key={m.hmoId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
                    >
                      <div>
                        <p className="text-sm font-medium">{m.hmoName}</p>
                        <p className="text-xs text-muted-foreground">{m.plans.join(" · ")}</p>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="reviews" className="m-0 space-y-3 p-4">
                {provider.reviews.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No patient reviews recorded yet.
                  </p>
                ) : (
                  provider.reviews.map((r) => (
                    <div key={r.id} className="rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium">{r.patientRef}</p>
                        <span className="flex items-center gap-1 text-sm tabular-nums">
                          <Star className="h-3.5 w-3.5 text-warning" /> {r.rating.toFixed(1)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{r.comment}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">{r.date}</p>
                    </div>
                  ))
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Popularity signals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Field label="Popularity score" value={provider.popularityScore} />
              <Field label="Active bookings" value={provider.activeBookings.toLocaleString()} />
              <Field
                label="Completed encounters"
                value={provider.completedEncounters.toLocaleString()}
              />
              <Field
                label="Rating"
                value={`${provider.averageRating.toFixed(1)} from ${provider.reviewCount} reviews`}
              />
              <p className="text-[11px] text-muted-foreground">
                Score = (bookings × 0.4) + (encounters × 0.3) + (rating × 0.3)
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Quality audit</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Field label="Audit score" value={`${provider.auditScore} / 100`} />
              <Field label="Last audited" value={provider.lastAuditedAt || "—"} />
              <Field label="HMO networks" value={provider.hmoNetworks} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
