import { Schedule } from "@/components/Schedule";
import { useLab } from "@/lib/lab-store";
import { fields, useManagement } from "@/lib/management";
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
  const { user, staffRole, owner, branches } = useAuth();
  const { team } = useLab();
  const { data, save } = useManagement();
  return (
    <AppShell>
      <PageHeader title="Settings" subtitle="Account, notifications and team access" />

      {owner && <Schedule />}
      <a className="text-primary underline block mb-4" href="mailto:laboratories@healthprovida.ng">
        Contact support
      </a>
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

        {owner && (
          <Surface title="Team access" className="lg:col-span-2">
            <div className="space-y-4 p-5">
              <form
                className="lab-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save("staff", fields(e.currentTarget));
                }}
              >
                <label>
                  Verified staff email
                  <input required type="email" name="email" />
                </label>
                <label>
                  Branch
                  <select name="branch" required>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Role
                  <select name="role">
                    <option value="lab_technician">Technician</option>
                    <option value="lab_scientist">Scientist</option>
                    <option value="lab_phlebotomist">Phlebotomist</option>
                  </select>
                </label>
                <Button>Assign staff</Button>
              </form>
              {team.map((t) => (
                <p key={t.id}>
                  {t.email} · {t.role.replaceAll("_", " ")} ·{" "}
                  {branches.find((b) => b.id === t.branch)?.name ?? "All branches"}{" "}
                  {t.id !== user?.id && (
                    <Button
                      variant="outline"
                      onClick={() => void save("remove", { email: t.email })}
                    >
                      Remove access
                    </Button>
                  )}
                </p>
              ))}
              {data && (
                <form
                  className="lab-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save("digest", fields(e.currentTarget));
                  }}
                >
                  <label>
                    Daily summary in WAT
                    <input
                      type="time"
                      required
                      name="time"
                      defaultValue={data.profile.digest_time?.slice(0, 5)}
                    />
                  </label>
                  <Button>Save summary time</Button>
                </form>
              )}
            </div>
          </Surface>
        )}
      </div>
    </AppShell>
  );
}
