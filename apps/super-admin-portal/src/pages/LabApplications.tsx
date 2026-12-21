import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";

export default function LabApplications() {
  const { role } = useAuth();
  const cache = useQueryClient();
  const applications = useQuery({
    queryKey: ["lab-applications"],
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("lab_applications")
        .select("*")
        .eq("status", "pending")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const review = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      const { error } = await supabase!
        .from("lab_applications")
        .update({ status })
        .eq("id", id)
        .eq("status", "pending")
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast.success(
        status === "approved"
          ? "Laboratory approved. The applicant now has laboratory admin access."
          : "Application rejected.",
      );
      return cache.invalidateQueries({ queryKey: ["lab-applications"] });
    },
    onError: () => toast.error("Unable to record application decision"),
  });
  return (
    <section className="mb-6 rounded-lg border p-4">
      <h2 className="font-semibold">Laboratory applications</h2>
      {applications.isLoading && <p>Loading applications…</p>}
      {applications.isError && <p role="alert">Unable to load applications.</p>}
      {applications.data?.length === 0 && <p>No applications awaiting review.</p>}
      {applications.data?.map((a) => (
        <details key={a.id} className="border-t py-2">
          <summary>
            {a.lab_name} · {a.registration_number}
          </summary>
          <p>
            {a.contact_person_name} · {a.email} · {a.phone}
          </p>
          <p>{[a.lab_type, a.website].filter(Boolean).join(" · ")}</p>
          <h3 className="mt-3 font-medium">Branches and operating hours</h3>
          {a.branches.map(
            (
              b: {
                name: string;
                address: string;
                city: string;
                state: string;
                phone?: string;
                operating_hours: {
                  day: string;
                  isOpen: boolean;
                  openTime: string;
                  closeTime: string;
                }[];
              },
              i: number,
            ) => (
              <div key={i} className="mb-2">
                <p>
                  {b.name} · {[b.address, b.city, b.state, b.phone].filter(Boolean).join(", ")}
                </p>
                <p>
                  {b.operating_hours
                    .map(
                      (h) => h.day + " " + (h.isOpen ? h.openTime + "–" + h.closeTime : "closed"),
                    )
                    .join(", ")}
                </p>
              </div>
            ),
          )}
          <h3 className="font-medium">Test catalogue</h3>
          <p>
            Home collection {a.home_collection ? "available" : "unavailable"}
            {a.turnaround_time_hours && ` · Within ${a.turnaround_time_hours} hours`}
          </p>
          <p>
            {[...a.test_catalog.selected_categories, ...a.test_catalog.selected_tests].join(", ")}
          </p>
          {a.test_catalog.custom_tests.map(
            (t: { name: string; category: string; price: string }, i: number) => (
              <p key={i}>
                {t.name} · {t.category} · ₦{t.price}
              </p>
            ),
          )}
          {role === "super_admin" ? (
            <div className="flex gap-2">
              {["approved", "rejected"].map((status) => (
                <Button
                  key={status}
                  variant="outline"
                  disabled={review.isPending}
                  onClick={() => review.mutate({ id: a.id, status })}
                >
                  {status === "approved" ? "Approve application" : "Reject application"}
                </Button>
              ))}
            </div>
          ) : (
            <p>Only a super admin can review this application.</p>
          )}
        </details>
      ))}
    </section>
  );
}
