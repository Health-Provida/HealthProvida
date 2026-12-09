import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { PageHeader, Surface } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const prefs = [
  { id: "orders", label: "New order alerts", desc: "Notify me when a new order is routed here" },
  { id: "samples", label: "Sample updates", desc: "Collection and processing status changes" },
  { id: "results", label: "Result reminders", desc: "Remind me about results awaiting review" },
  { id: "pricing", label: "Pricing changes", desc: "Updates to listed Health Provida prices" },
];

export default function Settings() {
  const { user, staffRole, labId } = useAuth();
  const team = useQuery({
    queryKey: ["lab-team", labId],
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("lab_staff")
        .select("user_id,role")
        .eq("lab_id", labId)
        .eq("is_active", true);
      if (error) throw error;
      return data;
    },
  });
  return (
    <AppShell>
      <PageHeader title="Settings" subtitle="Account, notifications and team access" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Surface title="Account">
          <form
            className="grid gap-4 px-5 py-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get("name");
              const { error } = await supabase!.auth.updateUser({ data: { full_name: name } });
              if (error) toast.error(error.message);
              else toast.success("Account updated");
            }}
          >
            <div>
              <Label className="text-[13px]">Full name</Label>
              <Input
                className="mt-1.5"
                name="name"
                required
                defaultValue={user?.user_metadata?.full_name ?? ""}
              />
            </div>
            <div>
              <Label className="text-[13px]">Email</Label>
              <Input className="mt-1.5" value={user?.email ?? ""} readOnly />
            </div>
            <div>
              <Label className="text-[13px]">Role</Label>
              <Input className="mt-1.5" value={staffRole ?? ""} readOnly />
            </div>
            <Button className="w-fit bg-brand-blue hover:bg-brand-blue/90">Save account</Button>
          </form>
        </Surface>

        <Surface title="Notification preferences">
          <ul className="divide-y divide-border">
            {prefs.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-[14px] font-medium text-foreground">{p.label}</p>
                  <p className="text-[12.5px] text-muted-foreground">{p.desc}</p>
                </div>
                <Switch
                  checked={user?.user_metadata?.lab_preferences?.[p.id] ?? true}
                  aria-label={p.label}
                  onCheckedChange={async (checked) => {
                    const { error } = await supabase!.auth.updateUser({
                      data: {
                        lab_preferences: {
                          ...user?.user_metadata?.lab_preferences,
                          [p.id]: checked,
                        },
                      },
                    });
                    if (error) toast.error(error.message);
                  }}
                />
              </li>
            ))}
          </ul>
        </Surface>

        <Surface title="Team access" className="lg:col-span-2">
          <ul className="divide-y divide-border">
            {team.isError && <li>Unable to load team members.</li>}
            {team.data?.map((member) => (
              <li key={member.user_id} className="px-5 py-3">
                {user && member.user_id === user.id ? user.email : member.user_id} ·{" "}
                {member.role.replaceAll("_", " ")}
              </li>
            ))}{" "}
          </ul>
        </Surface>
      </div>
    </AppShell>
  );
}
