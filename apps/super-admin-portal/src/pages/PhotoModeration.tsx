/**
 * Task 3.14 — Facility Photo Moderation Page
 *
 * Admin review queue for clinic/facility photos submitted by providers.
 * - Fetches clinic_images where image_review_status = 'pending'
 * - Displays thumbnails categorized by clinic
 * - Approve / Reject / Request Reshoot actions
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Image,
  CheckCircle2,
  XCircle,
  RefreshCcw,
  Search,
  Eye,
  Camera,
  Building2,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
interface ClinicImage {
  id: string;
  clinic_id: string;
  image_url: string;
  category: string;
  image_review_status: "pending" | "approved" | "rejected" | "reshoot_requested";
  admin_notes?: string;
  created_at: string;
  clinic?: {
    name: string;
    city?: string;
    state?: string;
  };
}

/* ------------------------------------------------------------------ */
/* Mock data for local dev                                             */
/* ------------------------------------------------------------------ */
const mockImages: ClinicImage[] = [
  {
    id: "img-1",
    clinic_id: "clinic-1",
    image_url: "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=400",
    category: "reception_area",
    image_review_status: "pending",
    created_at: new Date(Date.now() - 86400000).toISOString(),
    clinic: { name: "Lagos General Hospital", city: "Lagos", state: "Lagos" },
  },
  {
    id: "img-2",
    clinic_id: "clinic-1",
    image_url: "https://images.unsplash.com/photo-1538108149393-fbbd81895907?w=400",
    category: "consulting_room",
    image_review_status: "pending",
    created_at: new Date(Date.now() - 72000000).toISOString(),
    clinic: { name: "Lagos General Hospital", city: "Lagos", state: "Lagos" },
  },
  {
    id: "img-3",
    clinic_id: "clinic-2",
    image_url: "https://images.unsplash.com/photo-1504439468489-c8920d796a29?w=400",
    category: "operating_theater",
    image_review_status: "pending",
    created_at: new Date(Date.now() - 43200000).toISOString(),
    clinic: { name: "Abuja Medical Centre", city: "Abuja", state: "FCT" },
  },
  {
    id: "img-4",
    clinic_id: "clinic-2",
    image_url: "https://images.unsplash.com/photo-1551190822-a9333d879b1f?w=400",
    category: "laboratory",
    image_review_status: "pending",
    created_at: new Date(Date.now() - 36000000).toISOString(),
    clinic: { name: "Abuja Medical Centre", city: "Abuja", state: "FCT" },
  },
];

/* ------------------------------------------------------------------ */
/* Fetch functions                                                     */
/* ------------------------------------------------------------------ */
async function fetchPendingImages(
  statusFilter: string,
): Promise<ClinicImage[]> {
  if (!supabase) return mockImages;

  const query = supabase
    .from("clinic_images")
    .select("id, clinic_id, image_url, category, image_review_status, admin_notes, created_at, clinics(name, city, state)")
    .order("created_at", { ascending: false });

  if (statusFilter !== "all") {
    query.eq("image_review_status", statusFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("fetchPendingImages:", error.message);
    return mockImages;
  }

  return (data ?? []).map((row: any) => ({
    id: row.id,
    clinic_id: row.clinic_id,
    image_url: row.image_url,
    category: row.category ?? "uncategorized",
    image_review_status: row.image_review_status,
    admin_notes: row.admin_notes,
    created_at: row.created_at,
    clinic: row.clinics ?? undefined,
  }));
}

async function updateImageStatus(
  imageId: string,
  status: "approved" | "rejected" | "reshoot_requested",
  notes?: string,
): Promise<void> {
  if (!supabase) return;
  const updatePayload: Record<string, any> = {
    image_review_status: status,
    reviewed_at: new Date().toISOString(),
  };
  if (notes) updatePayload.admin_notes = notes;

  const { error } = await supabase
    .from("clinic_images")
    .update(updatePayload)
    .eq("id", imageId);

  if (error) throw error;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const categoryLabels: Record<string, string> = {
  reception_area: "Reception Area",
  consulting_room: "Consulting Room",
  operating_theater: "Operating Theater",
  laboratory: "Laboratory",
  ward: "Ward",
  exterior: "Exterior",
  uncategorized: "Other",
};

function statusColor(s: string) {
  switch (s) {
    case "approved":
      return "bg-green-100 text-green-700 border-green-200";
    case "rejected":
      return "bg-red-100 text-red-700 border-red-200";
    case "reshoot_requested":
      return "bg-amber-100 text-amber-700 border-amber-200";
    default:
      return "bg-blue-100 text-blue-700 border-blue-200";
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */
export default function PhotoModeration() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [search, setSearch] = useState("");
  const [selectedImage, setSelectedImage] = useState<ClinicImage | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data: images = [], isLoading } = useQuery({
    queryKey: ["photo-moderation", statusFilter],
    queryFn: () => fetchPendingImages(statusFilter),
  });

  const mutation = useMutation({
    mutationFn: ({
      imageId,
      status,
      notes,
    }: {
      imageId: string;
      status: "approved" | "rejected" | "reshoot_requested";
      notes?: string;
    }) => updateImageStatus(imageId, status, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["photo-moderation"] });
      setSelectedImage(null);
      setAdminNotes("");
      setPreviewOpen(false);
    },
  });

  const filtered = images.filter((img) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      img.clinic?.name?.toLowerCase().includes(q) ||
      img.category.toLowerCase().includes(q) ||
      img.clinic?.city?.toLowerCase().includes(q)
    );
  });

  // Group by clinic
  const grouped = filtered.reduce<Record<string, ClinicImage[]>>((acc, img) => {
    const key = img.clinic?.name ?? img.clinic_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(img);
    return acc;
  }, {});

  function handleAction(
    image: ClinicImage,
    status: "approved" | "rejected" | "reshoot_requested",
  ) {
    mutation.mutate(
      { imageId: image.id, status, notes: adminNotes || undefined },
      {
        onSuccess: () => {
          const labels = {
            approved: "Photo approved",
            rejected: "Photo rejected",
            reshoot_requested: "Reshoot requested",
          };
          toast.success(labels[status], {
            description: `${image.clinic?.name ?? "Clinic"} — ${categoryLabels[image.category] ?? image.category}`,
          });
        },
        onError: (err: any) => {
          toast.error("Action failed", { description: err.message });
        },
      },
    );
  }

  /* ── Stats ─────────────────────────────────────────────────────── */
  const pendingCount = images.filter(
    (i) => i.image_review_status === "pending",
  ).length;
  const approvedCount = images.filter(
    (i) => i.image_review_status === "approved",
  ).length;
  const rejectedCount = images.filter(
    (i) => i.image_review_status === "rejected",
  ).length;

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
              <Camera className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold">{images.length}</p>
              <p className="text-xs text-muted-foreground">Total Photos</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100">
              <Clock className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <p className="text-2xl font-bold">{pendingCount}</p>
              <p className="text-xs text-muted-foreground">Pending Review</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-100">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold">{approvedCount}</p>
              <p className="text-xs text-muted-foreground">Approved</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 pt-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100">
              <XCircle className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <p className="text-2xl font-bold">{rejectedCount}</p>
              <p className="text-xs text-muted-foreground">Rejected</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by clinic name or category…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="reshoot_requested">Reshoot Requested</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex min-h-[30vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
            <p className="text-sm text-muted-foreground">Loading photos…</p>
          </div>
        </div>
      )}

      {/* Empty */}
      {!isLoading && filtered.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16">
            <Image className="h-12 w-12 text-muted-foreground/40" />
            <p className="text-muted-foreground">No photos match the current filter</p>
          </CardContent>
        </Card>
      )}

      {/* Grouped by clinic */}
      {Object.entries(grouped).map(([clinicName, clinicImages]) => (
        <Card key={clinicName}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              {clinicName}
              <Badge variant="secondary" className="ml-2">
                {clinicImages.length} photo{clinicImages.length !== 1 ? "s" : ""}
              </Badge>
              {clinicImages[0]?.clinic?.city && (
                <span className="text-xs font-normal text-muted-foreground">
                  · {clinicImages[0].clinic.city}
                  {clinicImages[0].clinic.state ? `, ${clinicImages[0].clinic.state}` : ""}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {clinicImages.map((img) => (
                <div
                  key={img.id}
                  className="group relative overflow-hidden rounded-lg border bg-muted/30"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <img
                      src={img.image_url}
                      alt={categoryLabels[img.category] ?? img.category}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      loading="lazy"
                    />
                  </div>

                  {/* Overlay */}
                  <div className="absolute inset-0 flex flex-col justify-between bg-black/0 transition-colors duration-200 group-hover:bg-black/40">
                    <div className="flex justify-end p-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          setSelectedImage(img);
                          setAdminNotes(img.admin_notes ?? "");
                          setPreviewOpen(true);
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="flex gap-1 p-2 opacity-0 transition-opacity group-hover:opacity-100">
                      {img.image_review_status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            className="h-7 flex-1 bg-green-600 text-xs hover:bg-green-700"
                            onClick={() => handleAction(img, "approved")}
                          >
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 flex-1 text-xs"
                            onClick={() => handleAction(img, "rejected")}
                          >
                            <XCircle className="mr-1 h-3 w-3" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Category & status label */}
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {categoryLabels[img.category] ?? img.category}
                    </span>
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${statusColor(img.image_review_status)}`}
                    >
                      {img.image_review_status.replace("_", " ")}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Full Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Image className="h-5 w-5" />
              Photo Review —{" "}
              {selectedImage?.clinic?.name ?? "Unknown Clinic"}
            </DialogTitle>
          </DialogHeader>

          {selectedImage && (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-lg border">
                <img
                  src={selectedImage.image_url}
                  alt={categoryLabels[selectedImage.category]}
                  className="w-full object-contain"
                  style={{ maxHeight: 400 }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Badge variant="outline">
                  {categoryLabels[selectedImage.category] ?? selectedImage.category}
                </Badge>
                <Badge
                  variant="outline"
                  className={statusColor(selectedImage.image_review_status)}
                >
                  {selectedImage.image_review_status.replace("_", " ")}
                </Badge>
                <span className="text-muted-foreground">
                  Uploaded{" "}
                  {new Date(selectedImage.created_at).toLocaleDateString("en-NG", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Admin Notes</label>
                <Textarea
                  placeholder="Add a note (e.g., reason for rejection, reshoot instructions)…"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              className="border-amber-300 text-amber-700 hover:bg-amber-50"
              disabled={mutation.isPending}
              onClick={() => selectedImage && handleAction(selectedImage, "reshoot_requested")}
            >
              <RefreshCcw className="mr-1.5 h-4 w-4" />
              Request Reshoot
            </Button>
            <Button
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => selectedImage && handleAction(selectedImage, "rejected")}
            >
              <XCircle className="mr-1.5 h-4 w-4" />
              Reject
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              disabled={mutation.isPending}
              onClick={() => selectedImage && handleAction(selectedImage, "approved")}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
