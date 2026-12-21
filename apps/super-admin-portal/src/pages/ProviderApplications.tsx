import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

function FileReview({
  application,
  slot,
  label,
  file,
  refresh,
}: {
  application: {
    id: string;
    applicant_id: string | null;
    requested_changes: Record<string, { reason: string }>;
  };
  slot: string;
  label: string;
  file: string | null;
  refresh: () => void;
}) {
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState(false);
  const registration = slot === "registration" || slot === "identity";
  const [opening, setOpening] = useState(false);
  async function viewDocument() {
    if (!file) return;
    setOpening(true);
    try {
      const { data, error } = await supabase!.storage.from("registration-documents").download(file);
      if (error) throw error;
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "registration-document." + file.split(".").pop();
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error("Could not download the registration document");
    } finally {
      setOpening(false);
    }
  }
  const flag = useMutation({
    mutationFn: async () => {
      const { error } = await supabase!.rpc("flag_application_file", {
        app_id: application.id,
        slot,
        expected_file: file,
        reason: reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setEditing(false);
      setReason("");
      refresh();
    },
    onError: () => {
      toast.error("Could not request changes. Refresh the file and try again.");
      refresh();
    },
  });
  const correction = application.requested_changes[slot];
  return (
    <li className="space-y-2 py-3">
      <strong>{label}</strong>
      {file &&
        (registration ? (
          <Button variant="link" disabled={opening} onClick={viewDocument}>
            Download document
          </Button>
        ) : (
          file.startsWith("https://") && (
            <a className="ml-3 underline" href={file} target="_blank" rel="noreferrer">
              View photo
            </a>
          )
        ))}
      {!file && <span className="ml-3">Not submitted</span>}
      {correction ? (
        <p>Awaiting provider update · {correction.reason}</p>
      ) : (
        slot !== "identity" &&
        application.applicant_id &&
        (editing ? (
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              flag.mutate();
            }}
          >
            <label>
              What should the provider change?
              <textarea
                required
                maxLength={1000}
                className="block w-full rounded border p-2"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div>
              <Button disabled={flag.isPending || !reason.trim()}>Send request</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            Request {file ? "replacement" : "document"}
          </Button>
        ))
      )}
    </li>
  );
}

export default function ProviderApplications() {
  const cache = useQueryClient();
  const [created, setCreated] = useState<string>();
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ["provider-applications"] });
  };
  const pending = useQuery({
    queryKey: ["provider-applications"],
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("provider_applications")
        .select(
          "id,applicant_id,practitioner_name,address,practitioner_type,email,phone,specialties,facility_image_url,facility_image_urls,registration_document,registration_number,requested_changes,operating_hours",
        )
        .eq("status", "pending")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const approve = useMutation({
    mutationFn: async ({ id, imaging }: { id: string; imaging: boolean }) => {
      const { data, error } = imaging
        ? await supabase!.functions.invoke("imaging-registration", {
            body: { action: "approve", id },
          })
        : await supabase!.rpc("approve_provider_application", { app_id: id });
      if (error) throw error;
      return data.clinic_id;
    },
    onSuccess: (id) => {
      setCreated(String(id));
      refresh();
      void cache.invalidateQueries({ queryKey: ["providers"] });
    },
    onError: () => {
      toast.error("Application could not be approved");
      refresh();
    },
  });
  return (
    <section className="mb-6 rounded-lg border p-4">
      <h2 className="font-semibold">Provider applications</h2>
      {created && <Link to={"/providers/" + created}>View approved clinic</Link>}
      {pending.isLoading && <p>Loading applications…</p>}
      {pending.isError && <button onClick={refresh}>Could not load applications. Retry</button>}
      {pending.data?.length === 0 && <p>No pending applications.</p>}
      {pending.data?.map((a) => {
        const extra = a.operating_hours?.[7]?.imaging;
        const imaging = extra?.version === 1;
        const identity =
          imaging &&
          typeof extra.identity === "string" &&
          extra.identity.startsWith(a.applicant_id + "/")
            ? extra.identity
            : null;
        const photos: string[] = a.facility_image_urls?.length
          ? a.facility_image_urls
          : a.facility_image_url
            ? [a.facility_image_url]
            : [];
        const changes = Object.keys(a.requested_changes).length > 0;
        return (
          <details key={a.id} className="border-t py-2">
            <summary>
              {a.practitioner_name} · {changes ? "Awaiting corrections" : "Ready for review"}
            </summary>
            <p>
              {a.practitioner_type} · {a.address}
            </p>
            <p>
              {a.email} · {a.phone}
            </p>
            <p>{a.specialties?.join(", ")}</p>
            {a.registration_number && <p>Registration number · {a.registration_number}</p>}
            {imaging && (
              <div className="my-3 space-y-1 rounded border p-3">
                <strong>Imaging center · {String(extra.branch)}</strong>
                <p>
                  {String(extra.type === "Other" ? extra.otherType : extra.type)} ·{" "}
                  {String(extra.website)}
                </p>
                <p>
                  {[extra.contact, extra.role, extra.email, extra.phone]
                    .filter(Boolean)
                    .map(String)
                    .join(" · ")}
                </p>
                <p>
                  {extra.scheduled && "Scheduled appointments · "}
                  {extra.walkIn && "Walk-ins · "}
                  {String(extra.turnaround)}
                </p>
                <p>
                  {String(extra.contrast)} {String(extra.preparation)}
                </p>
                {Array.isArray(extra.services) &&
                  extra.services.map((s: Record<string, string>, i: number) => (
                    <p key={i}>
                      {String(s?.category)} · {String(s?.name)} · ₦{String(s?.price)} ·{" "}
                      {String(s?.duration)} min
                    </p>
                  ))}
                {Array.isArray(a.operating_hours) &&
                  a.operating_hours.slice(0, 7).map((h: Record<string, string>, i: number) => (
                    <p key={i}>
                      {String(h?.day)} ·{" "}
                      {h?.isOpen ? String(h.openTime) + " – " + String(h.closeTime) : "Closed"}
                    </p>
                  ))}
              </div>
            )}
            <ul className="divide-y">
              {imaging && (
                <FileReview
                  application={a}
                  slot="identity"
                  label="Representative identity document"
                  file={identity}
                  refresh={refresh}
                />
              )}
              <FileReview
                application={a}
                slot="registration"
                label="Registration document"
                file={a.registration_document}
                refresh={refresh}
              />
              {photos.map((url, i) => (
                <FileReview
                  key={url}
                  application={a}
                  slot={"photo-" + (i + 1)}
                  label={"Facility photo " + (i + 1)}
                  file={url}
                  refresh={refresh}
                />
              ))}
            </ul>
            <Button
              disabled={changes || approve.isPending}
              onClick={() => approve.mutate({ id: a.id, imaging })}
            >
              Approve provider application
            </Button>
          </details>
        );
      })}
    </section>
  );
}
