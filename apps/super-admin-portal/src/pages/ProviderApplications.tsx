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
  const registration = ["registration", "identity", "professional", "photo"].includes(slot);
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
        !["identity", "professional", "photo"].includes(slot) &&
        !(
          slot === "registration" &&
          "operating_hours" in application &&
          (application as { operating_hours?: Array<{ imaging?: unknown }> }).operating_hours?.[7]
            ?.imaging
        ) &&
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
    mutationFn: async ({ id }: { id: string; imaging: boolean }) => {
      const { data, error } = await supabase!.rpc("approve_provider_application", { app_id: id });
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
      <ImagingReview refresh={refresh} />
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
            {!imaging && (
              <Button
                disabled={changes || approve.isPending}
                onClick={() => approve.mutate({ id: a.id, imaging })}
              >
                Approve provider application
              </Button>
            )}
            {imaging &&
              (["professional", "photo"] as const).map(
                (key) =>
                  extra[key] && (
                    <FileReview
                      key={key}
                      application={a}
                      slot={key}
                      label={key === "professional" ? "Professional evidence" : "Center photo"}
                      file={String(extra[key])}
                      refresh={refresh}
                    />
                  ),
              )}
          </details>
        );
      })}
    </section>
  );
}

type ReviewRow = {
  id: string;
  name: string;
  status: string;
  label: string;
  clinic_id: number;
  changes?: Record<string, string>;
};
async function imagingRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase!.functions.invoke("imaging-registration", { body });
  if (error)
    throw new Error(
      (await error.context?.json?.().catch(() => null))?.error ||
        "Unable to update imaging verification.",
    );
  return data;
}
function ImagingReview({ refresh }: { refresh: () => void }) {
  const queue = useQuery({
    queryKey: ["imaging-queue"],
    queryFn: () =>
      imagingRequest({ action: "queue" }) as Promise<{
        centers: {
          clinic_id: number;
          name: string;
          lifecycle: string;
          expires_at?: string;
          licence?: string;
          regulator?: string;
          pending?: string;
          own: boolean;
          proposed_licence?: string;
          proposed_regulator?: string;
          expiry?: string;
          reason?: string;
        }[];
        entries: ReviewRow[];
        documents: ReviewRow[];
        edits: ReviewRow[];
      }>,
  });
  const save = useMutation({
    mutationFn: imagingRequest,
    onSuccess: () => {
      toast.success("Saved");
      void queue.refetch();
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const submit = (action: string, id?: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    save.mutate({
      ...form,
      id,
      action,
      ...(["promote", "licence"].includes(action) ? { center: Number(form.center) } : {}),
      approved: form.approved === "on",
      accept: form.decision === "Approve",
    });
  };
  return (
    <details className="my-3 rounded-lg border p-4 text-sm [&_form]:my-4 [&_form]:flex [&_form]:flex-wrap [&_form]:gap-3 [&_input]:border [&_input]:p-2 [&_select]:border">
      <summary className="cursor-pointer font-semibold">Imaging Center Verification</summary>
      {queue.isError && <button onClick={() => queue.refetch()}>Unable to load. Retry</button>}
      <form onSubmit={submit("field")}>
        <input name="name" required placeholder="Imaging center name" />
        <input type="email" required name="email" placeholder="Applicant email" />
        <Button disabled={save.isPending}>Create field draft</Button>
      </form>
      {queue.data?.entries.map((row) => (
        <details key={row.id}>
          <summary>
            {row.name} · {row.status} · {row.clinic_id || row.id}
          </summary>
          <form onSubmit={submit("decide", row.id)}>
            <select name="status" required aria-label="Next stage">
              <option value="">Next stage</option>
              {[
                "More information needed",
                "Site visit scheduled",
                "Awaiting approval",
                "Verified",
                "Rejected",
                "Suspended",
                "Delisted",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input name="reason" required minLength={3} placeholder="Reason" />
            <input name="flags" placeholder="Items to correct" />
            <input name="regulator" placeholder="Regulator" />
            <label>
              Licence expiry <input type="date" name="expiry" />
            </label>
            <Button disabled={save.isPending}>Record decision</Button>
          </form>
        </details>
      ))}
      <details className="my-4 rounded-xl bg-[#f0f7f3] p-4">
        <summary className="cursor-pointer font-semibold text-[#064e3b]">
          Existing centers and licence renewals
        </summary>
        <p className="my-2">
          A second officer must confirm the licence. Existing approvals stay in place until expiry
          or a new decision.
        </p>
        {queue.data?.centers?.map((c) => (
          <section
            key={c.clinic_id}
            className="my-3 rounded-lg border border-[#dce5df] bg-white p-4"
          >
            <h3 className="font-semibold">
              {c.name} · {c.clinic_id}
            </h3>
            <p>
              {c.lifecycle} {c.licence} {c.regulator}{" "}
              {c.expires_at && " · Expires " + c.expires_at.slice(0, 10)}
            </p>
            {c.pending ? (
              <>
                <p>
                  Proposed licence {c.proposed_licence} · {c.proposed_regulator} ·{" "}
                  {c.expiry?.slice(0, 10)}
                </p>
                <p>{c.reason}</p>
                {c.own ? (
                  <p>Awaiting another officer</p>
                ) : (
                  <form onSubmit={submit("review-licence", c.pending)}>
                    <select name="decision" required aria-label="Licence decision">
                      <option value="">Decision</option>
                      <option>Approve</option>
                      <option>Reject</option>
                    </select>
                    <input name="reason" required minLength={3} placeholder="Decision reason" />
                    <Button disabled={save.isPending}>Record licence decision</Button>
                  </form>
                )}
              </>
            ) : (
              <form onSubmit={submit("licence")}>
                <input type="hidden" name="center" value={c.clinic_id} />
                <input
                  required
                  name="licence"
                  placeholder="Licence number"
                  defaultValue={c.licence ?? ""}
                />
                <input
                  required
                  name="regulator"
                  placeholder="Regulator"
                  defaultValue={c.regulator ?? ""}
                />
                <label>
                  Expiry <input type="date" name="expiry" required />
                </label>
                <input required name="reason" placeholder="Evidence reviewed" minLength={3} />
                <Button disabled={save.isPending}>Send for second review</Button>
              </form>
            )}
          </section>
        ))}
      </details>
      <details className="my-4 rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">Manage imaging catalogue</summary>
        <form onSubmit={submit("catalog")}>
          <input required name="code" placeholder="Catalogue code" />
          <input required name="name" placeholder="Scan name" />
          <input required name="modality" placeholder="Modality" />
          <input name="synonyms" placeholder="Synonyms, comma separated" />
          <textarea
            className="w-full rounded border p-2"
            name="preparation"
            placeholder="Approved preparation instructions, if provided"
            maxLength={2000}
          />
          <label>
            <input type="checkbox" name="approved" required /> I have verified this entry and
            clinical approval for any preparation instructions.
          </label>
          <Button disabled={save.isPending}>Save catalogue entry</Button>
        </form>
      </details>
      {queue.data?.documents.map((row) => (
        <form key={row.id} onSubmit={submit("document", row.id)}>
          Center {row.clinic_id} · {row.label}
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                const data = await imagingRequest({ action: "read-document", id: row.id });
                if (!(data instanceof Blob)) throw new Error("Document unavailable.");
                const link = document.createElement("a");
                link.download = "verification.pdf";
                link.href = URL.createObjectURL(data);
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 60000);
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            Download private PDF
          </Button>
          <select name="status">
            <option>Verified</option>
            <option>More information needed</option>
            <option>Rejected</option>
          </select>
          <input name="reason" required placeholder="Reason" />
          <Button disabled={save.isPending}>Review document</Button>
        </form>
      ))}
      {queue.data?.edits.map((row) => (
        <form key={row.id} onSubmit={submit("profile", row.id)}>
          {Object.entries(row.changes ?? {}).map(([key, v]) => (
            <p key={key}>
              {key} · {v}
            </p>
          ))}
          <select name="decision">
            <option>Approve</option>
            <option>Reject</option>
          </select>
          <input name="reason" required placeholder="Reason" />
          <Button disabled={save.isPending}>Review profile</Button>
        </form>
      ))}
      <form onSubmit={submit("promote")}>
        <input required type="number" name="center" placeholder="Verified center ID" />
        <input name="district" required placeholder="District" />
        <input name="category" required placeholder="Category" />
        <label>
          Start <input name="starts" required type="date" />
        </label>
        <label>
          End <input name="ends" required type="date" />
        </label>
        <Button disabled={save.isPending}>Schedule promotion</Button>
      </form>
    </details>
  );
}
