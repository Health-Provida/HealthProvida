import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@healthprovida/supabase";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Routes, Route, Navigate, useLocation, Link } from "react-router-dom";
const Landing = lazy(() => import("./pages/Landing"));
const Registration = lazy(() => import("./pages/Registration"));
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
function Login({ signup = false }: { signup?: boolean }) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Card>
      <h2 className="mb-4 font-semibold">{signup ? "Create your provider account" : "Sign in"}</h2>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          try {
            setError("");
            setNotice("");
            const credentials = {
              email: String(form.get("email")).trim(),
              password: String(form.get("password")),
            };
            const { data, error } = signup
              ? await db().auth.signUp({
                  ...credentials,
                  options: {
                    emailRedirectTo: window.location.origin + import.meta.env.BASE_URL + "register",
                    data: { first_name: form.get("first"), last_name: form.get("last") },
                  },
                })
              : await db().auth.signInWithPassword(credentials);
            if (signup && error && /error sending confirmation email/i.test(error.message)) {
              setError(
                "We couldn’t send the confirmation email. Check your email address and try again. If the address is correct, please try again later.",
              );
            } else if (error) setError(error.message);
            else if (!data.session)
              setNotice("Check your email to confirm your account, then sign in to continue.");
          } catch {
            setError("Unable to connect. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {signup && (
          <>
            <label className="form-field">
              First name
              <input className="field" required name="first" />
            </label>
            <label className="form-field">
              Last name
              <input className="field" required name="last" />
            </label>
          </>
        )}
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
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={signup ? 8 : undefined}
          />
        </label>
        {error && (
          <div role="alert" className="warning-banner">
            {error}
          </div>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
        </button>
        {notice && <p role="status">{notice}</p>}
        <Link
          className="underline"
          to={signup ? "/login" : "/register"}
          state={{ from: "/register" }}
        >
          {signup ? "Already have an account? Sign in" : "Create an account"}
        </Link>
        <Link to="/">Back to overview</Link>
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
  if (!error && !list.isPending && !center) return <Navigate replace to="/register" />;
  if (error)
    return (
      <Card>
        <p role="alert">{error.message}</p>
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
  if (location.pathname === "/")
    return (
      <Suspense fallback={<Card>Loading…</Card>}>
        <Landing />
      </Suspense>
    );
  if (!supabase) return <Card>Supabase configuration is missing. Contact your administrator.</Card>;
  if (user === undefined) return <Card>Checking your session…</Card>;
  const from = location.state?.from;
  return (
    <Routes>
      <Route
        path="/register"
        element={
          user ? (
            <Suspense fallback={<Card>Loading registration…</Card>}>
              <Registration key={user.id} user={user} signOut={signOut} />
            </Suspense>
          ) : (
            <Login signup key="signup" />
          )
        }
      />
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
