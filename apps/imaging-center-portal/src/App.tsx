import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@healthprovida/supabase";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Routes, Route, Navigate, useLocation, Link } from "react-router-dom";
const Landing = lazy(() => import("./pages/Landing"));
const Registration = lazy(() => import("./pages/Registration"));
import { db, centers, loadPortal, loadWorkflow } from "./lib/api";
const Shell = lazy(() => import("./components/Shell"));
import { access } from "./lib/access";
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
        <h1 className="page-title mb-5">Imaging Center Portal</h1>
        {children}
      </section>
    </main>
  );
}
function Login({ signup = false }: { signup?: boolean }) {
  const [recover, setRecover] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Card>
      <h2 className="mb-4 font-semibold">
        {signup ? "Create your provider account" : recover ? "Recover your account" : "Sign in"}
      </h2>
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
            if (recover) {
              const { error } = await db().auth.resetPasswordForEmail(credentials.email, {
                redirectTo: window.location.origin + import.meta.env.BASE_URL + "recover",
              });
              if (error) throw error;
              setNotice("Check your email for a recovery link.");
              return;
            }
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
        {!recover && (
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
        )}
        {error && (
          <div role="alert" className="warning-banner">
            {error}
          </div>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy
            ? "Please wait…"
            : signup
              ? "Create account"
              : recover
                ? "Send recovery link"
                : "Sign in"}
        </button>
        {notice && <p role="status">{notice}</p>}
        {!signup && (
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setRecover(!recover);
              setError("");
              setNotice("");
            }}
          >
            {recover ? "Back to sign in" : "Forgot password?"}
          </button>
        )}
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
const keyFor = (id: string) => "imaging:center:" + id;
async function signOut() {
  const client = db();
  const { data } = await client.auth.getSession();
  if (data.session) sessionStorage.removeItem(keyFor(data.session.user.id));
  if (navigator.onLine) await access("logout").catch(() => undefined);
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) {
    // Supabase keeps local storage on network failure. Remove just this project's session.
    const host = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split(".")[0];
    localStorage.removeItem("sb-" + host + "-auth-token");
    window.location.replace(import.meta.env.BASE_URL + "login");
  }
}
function Gate({ user, children }: { user: Account; children: ReactNode }) {
  const cache = useQueryClient();
  const recovery = useLocation().pathname === "/recover";
  const [state, setState] = useState<"checking" | "password" | "code" | "ready" | "error">(
    "checking",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [requiresPassword, requirePassword] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [online, connected] = useState(navigator.onLine);
  useEffect(() => {
    const changed = () => connected(navigator.onLine);
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
    };
  }, []);
  useEffect(() => {
    let live = true;
    access("status")
      .then(async (status) => {
        if (!live) return;
        if (status.ok && !recovery) {
          setState("ready");
          return;
        }
        requirePassword(!!status.needsPassword && !recovery);
        if (status.needsPassword && !recovery) {
          setState("password");
          return;
        }
        setBusy(true);
        try {
          await access("send", { recovery });
          if (live) setState("code");
        } catch (e) {
          if (live) {
            setState("error");
            setMessage((e as Error).message);
          }
        } finally {
          if (live) setBusy(false);
        }
      })
      .catch((e) => {
        if (live) {
          setMessage(e.message);
          setState("error");
        }
      });
    return () => {
      live = false;
    };
  }, [attempt, recovery]);
  useEffect(() => {
    if (state !== "ready") return;
    let last = Date.now(),
      sent = last;
    function lock() {
      cache.clear();
      setState("error");
      setMessage("Session expired. Sign in again.");
    }
    function active() {
      const now = Date.now();
      if (now - last >= 43200000) {
        lock();
        return;
      }
      last = now;
      if (now - sent > 60000) {
        sent = now;
        void access("active")
          .then((r) => {
            if (!r.ok) lock();
          })
          .catch(() => undefined);
      }
    }
    const timer = setInterval(() => {
      if (Date.now() - last >= 43200000) lock();
    }, 15000);
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((k) => window.addEventListener(k, active, true));
    return () => {
      clearInterval(timer);
      events.forEach((k) => window.removeEventListener(k, active, true));
    };
  }, [state, cache]);
  if (state === "ready")
    return (
      <>
        {!online && (
          <div className="warning-banner" role="alert">
            Offline · Reconnect to confirm changes.
          </div>
        )}
        {children}
      </>
    );
  const send = async (form: FormData, resend = false) => {
    setBusy(true);
    setMessage("");
    try {
      if (resend || state === "password") {
        if (resend && requiresPassword) {
          setState("password");
          return;
        }
        await access("send", { recovery, resend: true, currentPassword: form.get("current") });
        setState("code");
        setMessage("A new code was sent.");
      } else {
        const result = await access("verify", { recovery, code: form.get("code") });
        if (!result.ok) throw new Error("Check your code.");
        if (recovery) {
          const { error } = await db().auth.updateUser({ password: String(form.get("new")) });
          if (error) throw error;
          await signOut();
          window.location.replace(import.meta.env.BASE_URL + "login");
        } else setState("ready");
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send(new FormData(e.currentTarget));
        }}
      >
        {state === "checking" ? (
          <p>Checking access…</p>
        ) : state === "error" ? (
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => {
              setState("checking");
              setMessage("");
              setAttempt((x) => x + 1);
            }}
          >
            Retry
          </button>
        ) : (
          <>
            {state === "password" ? (
              <label className="form-field">
                Confirm password
                <input
                  type="password"
                  required
                  name="current"
                  className="field"
                  autoComplete="current-password"
                />
              </label>
            ) : (
              <>
                <h2>Verify your email</h2>
                <p>Enter the six-digit code sent to {user.email}. It expires in 10 minutes.</p>
                <label className="form-field">
                  Email code
                  <input
                    name="code"
                    className="field pin"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                  />
                </label>
                {recovery && (
                  <label className="form-field">
                    New password
                    <input
                      required
                      type="password"
                      minLength={8}
                      autoComplete="new-password"
                      name="new"
                      className="field"
                    />
                  </label>
                )}
              </>
            )}
            <button className="btn btn-primary" disabled={busy}>
              {state === "password" ? "Send code" : recovery ? "Reset password" : "Verify code"}
            </button>
            {state === "code" && (
              <button type="button" disabled={busy} onClick={() => void send(new FormData(), true)}>
                Resend code
              </button>
            )}
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <button
          type="button"
          onClick={() => {
            cache.clear();
            void signOut();
          }}
        >
          Sign out
        </button>
      </form>
    </Card>
  );
}
function Workspace({ user }: { user: Account }) {
  const cache = useQueryClient();
  const [selected, select] = useState<number>(() =>
    Number(sessionStorage.getItem(keyFor(user.id))),
  );
  const list = useQuery({
    queryKey: ["centers", user.id],
    queryFn: centers,
    refetchInterval: 9000,
  });
  const center = list.data?.find((c) => c.clinic_id === selected) ?? list.data?.[0];
  useEffect(() => {
    if (!list.isSuccess) return;
    if (center) sessionStorage.setItem(keyFor(user.id), String(center.clinic_id));
    else sessionStorage.removeItem(keyFor(user.id));
    cache.removeQueries({
      predicate: (q) =>
        (["portal", "workflow"].includes(String(q.queryKey[0])) &&
          q.queryKey[2] !== center?.clinic_id) ||
        (q.queryKey[0] === "imaging-summary" && q.queryKey[1] !== center?.clinic_id),
    });
  }, [user.id, center, list.isSuccess, cache]);
  const portal = useQuery({
    queryKey: ["portal", user.id, center?.clinic_id],
    queryFn: () => loadPortal(center!.clinic_id),
    enabled: !!center,
    refetchInterval: 9000,
  });

  const { pathname } = useLocation();
  const role = portal.data?.role;
  useEffect(() => {
    if (!role) return;
    cache.removeQueries({
      predicate: (q) =>
        (q.queryKey[0] === "workflow" &&
          q.queryKey[2] === center?.clinic_id &&
          q.queryKey[3] !== role) ||
        (q.queryKey[0] === "imaging-summary" && role !== "Provider Owner"),
    });
  }, [role, center?.clinic_id, cache]);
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
          <button
            className="btn btn-primary"
            onClick={() => {
              cache.clear();
              void signOut();
            }}
          >
            Sign out
          </button>
        </div>
      </Card>
    );
  if (!center || !list.data || !portal.data || !workflow.data)
    return <Card>Loading your center…</Card>;
  return (
    <Suspense fallback={<Card>Loading workspace…</Card>}>
      <Shell
        key={center.clinic_id + ":" + role}
        data={{ ...portal.data, ...workflow.data }}
        center={center}
        centers={list.data}
        select={(id) => {
          cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "centers" });
          select(id);
        }}
        email={user.email}
        signOut={() => {
          cache.clear();
          void signOut();
        }}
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
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") cache.clear();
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
  const routes = (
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
      <Route path="/recover" element={<Navigate to="/login" replace />} />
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
  return user ? (
    <Gate user={user} key={user.id}>
      {routes}
    </Gate>
  ) : (
    routes
  );
}
