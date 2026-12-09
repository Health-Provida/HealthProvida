import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { PageHeader, Surface } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";

export default function Profile() {
  const { labId, staffRole } = useAuth();
  const profile = useQuery({
    queryKey: ["lab-profile", labId],
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("lab_organizations")
        .select(
          "name,registration_number,phone,email,about,is_verified,lab_branches(id,name,address),lab_operating_hours(day,is_open,open_time,close_time)",
        )
        .eq("id", labId)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const org = profile.data;
  return (
    <AppShell>
      <PageHeader title="Laboratory profile" subtitle={org?.name ?? ""} />
      {profile.isError && <p role="alert">Unable to load laboratory details.</p>}
      {org && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Surface title="Laboratory details">
            <form
              className="space-y-3 p-5"
              onSubmit={async (event) => {
                event.preventDefault();
                const fields = Object.fromEntries(new FormData(event.currentTarget));
                const { error } = await supabase!
                  .from("lab_organizations")
                  .update(fields)
                  .eq("id", labId)
                  .select("id")
                  .single();
                if (error) toast.error(error.message);
                else {
                  await profile.refetch();
                  toast.success("Laboratory profile saved");
                }
              }}
            >
              {(
                [
                  ["name", "Laboratory name"],
                  ["registration_number", "Registration number"],
                  ["email", "Email"],
                  ["phone", "Phone"],
                  ["about", "About"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block">
                  {label}
                  <Input
                    name={key}
                    required={key === "name"}
                    type={key === "email" ? "email" : "text"}
                    defaultValue={org[key] ?? ""}
                    readOnly={staffRole !== "lab_admin"}
                  />
                </label>
              ))}
              <p>{org.is_verified ? "Verified laboratory" : "Awaiting verification"}</p>
              {staffRole === "lab_admin" && <Button>Save changes</Button>}
            </form>
          </Surface>
          <div className="space-y-6">
            <Surface title="Branches">
              {org.lab_branches.map((b) => (
                <p key={b.id} className="p-4">
                  {b.name} · {b.address}
                </p>
              ))}
            </Surface>
            <Surface title="Operating hours">
              {org.lab_operating_hours.map((h) => (
                <p key={h.day} className="p-2">
                  {h.day} · {h.is_open ? [h.open_time, h.close_time].join(" – ") : "Closed"}
                </p>
              ))}
            </Surface>
          </div>
        </div>
      )}
    </AppShell>
  );
}
