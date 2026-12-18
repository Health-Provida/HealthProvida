import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@healthprovida/supabase";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { db, centers, loadPortal, loadWorkflow } from "./lib/api";
const Shell = lazy(() => import("./components/Shell"));
import { toast } from "sonner";

type Account = { id: string; email: string };
function Card({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section className="card w-full max-w-sm p-8 text-sm">
        <img
          className="mb-7 w-48"
          src={import.meta.env.BASE_URL + "health-provida-logo.png"}
          alt="Health Provida"
        />
        <h1 className="page-title mb-5">Imaging Centre Portal</h1>
        {children}
      </section>
    </main>
  );
}
function Login() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Card>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          try {
            const { error } = await db().auth.signInWithPassword({
              email: String(form.get("email")).trim(),
              password: String(form.get("password")),
            });
            if (error) setError(error.message);
          } catch {
            setError("Unable to connect. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="form-field">
          Email
          <input required className="field" autoComplete="username" name="email" type="email" />
        </label>
        <label className="form-field">
          Password
          <input
            required
            className="field"
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </label>
        {error && (
          <div role="alert" className="warning-banner">
            {error}
          </div>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </Card>
  );
}
async function signOut() {
  const { error } = await db().auth.signOut({ scope: "local" });
  if (error) toast.error(error.message);
}
function Workspace({ user }: { user: Account }) {
  const [selected, select] = useState<number>();
  const list = useQuery({
    queryKey: ["centers", user.id],
    queryFn: centers,
    refetchInterval: 60000,
  });
  const center = list.data?.find((c) => c.clinic_id === selected) ?? list.data?.[0];
  const portal = useQuery({
    queryKey: ["portal", user.id, center?.clinic_id],
    queryFn: () => loadPortal(center!.clinic_id),
    enabled: !!center,
    refetchInterval: 60000,
  });

  const { pathname } = useLocation();
  const role = portal.data?.role;
  // Poll the operational queue only while a workflow screen is visible.
  const workflow = useQuery({
    queryKey: ["workflow", user.id, center?.clinic_id, role],
    queryFn: () => loadWorkflow(center!.clinic_id, role!),
    enabled: !!center && !!role,
    refetchInterval: /^\/(dashboard|appointments|orders|schedule|performance)\/?$/.test(pathname)
      ? 5000
      : 60000,
  });
  const error = list.error ?? portal.error ?? workflow.error;
  if (error || (!list.isPending && !center))
    return (
      <Card>
        <p role="alert">
          {error?.message ??
            "This account is not linked to an active imaging centre. Contact your centre owner or Health Provida administrator."}
        </p>
        <div className="dialog-actions">
          <button
            className="btn btn-secondary"
            onClick={() =>
              list.refetch().then(() => {
                if (center) void portal.refetch();
                if (center && role) void workflow.refetch();
              })
            }
          >
            Retry
          </button>
          <button className="btn btn-primary" onClick={signOut}>
            Sign out
          </button>
        </div>
      </Card>
    );
  if (!center || !list.data || !portal.data || !workflow.data)
    return <Card>Loading your centre…</Card>;
  return (
    <Suspense fallback={<Card>Loading workspace…</Card>}>
      <Shell
        key={center.clinic_id}
        data={{ ...portal.data, ...workflow.data }}
        center={center}
        centers={list.data}
        select={select}
        email={user.email}
        signOut={signOut}
      />
    </Suspense>
  );
}

export default function App() {
  const [user, setUser] = useState<Account | null>();
  const cache = useQueryClient();
  const location = useLocation();
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") cache.clear();
      setUser(session ? { id: session.user.id, email: session.user.email ?? "" } : null);
    });
    return () => data.subscription.unsubscribe();
  }, [cache]);
  if (!supabase) return <Card>Supabase configuration is missing. Contact your administrator.</Card>;
  if (user === undefined) return <Card>Checking your session…</Card>;
  const from = location.state?.from;
  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate
              replace
              to={typeof from === "string" && /^\/[a-z-]+$/.test(from) ? from : "/dashboard"}
            />
          ) : (
            <Login />
          )
        }
      />
      <Route
        path="/*"
        element={
          user ? (
            <Workspace key={user.id} user={user} />
          ) : (
            <Navigate to="/login" replace state={{ from: location.pathname }} />
          )
        }
      />
    </Routes>
  );
}
