import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { client } from "./data";

function AuthPanel({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <main className="auth">
      <div className="auth-body">
        <section className="card stack">
          <img
            className="logo"
            width="166"
            src={import.meta.env.BASE_URL + "logo.png"}
            alt="HealthProvida"
          />
          <div>
            <h1>{title}</h1>
            <p>{hint}</p>
          </div>
          {children}
        </section>
        <footer className="row justify-center">
          <a href="/contact">Contact support</a>
          <a href="/privacy">Privacy policy</a>
          <a href="/terms">Terms of use</a>
        </footer>
      </div>
      <small>HealthProvida HMO Portal</small>
    </main>
  );
}

export function Password({
  name,
  label,
  existing = false,
}: {
  name: string;
  label: string;
  existing?: boolean;
}) {
  const [show, set] = useState(false);
  return (
    <label>
      {label}
      <span className="control">
        <LockKeyhole />
        <input
          type={show ? "text" : "password"}
          name={name}
          autoComplete={existing ? "current-password" : "new-password"}
          required
          minLength={existing ? 1 : 8}
          placeholder={
            existing ? "Enter your password" : "At least 8 characters"
          }
        />
        <button
          type="button"
          className="plain"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}

function Login({ forgot }: { forgot: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    setBusy(true);
    setError("");
    try {
      if (forgot) {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo:
            location.origin + import.meta.env.BASE_URL + "reset-password",
        });
        if (error) throw error;
        setSent(true);
      } else {
        const { error } = await client.auth.signInWithPassword({
          email,
          password: String(form.get("password")),
        });
        if (error) throw error;
      }
    } catch {
      setError(
        forgot
          ? "Could not request a reset. Please try again later."
          : "Sign-in failed. Check your work email, password and network connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthPanel
      title={forgot ? "Forgot password?" : "Welcome back"}
      hint={
        forgot
          ? "Enter your work email to receive reset instructions."
          : "Sign in to your HMO workspace."
      }
    >
      {sent ? (
        <p className="notice" role="status">
          If the address has an account, check your inbox for reset
          instructions.
        </p>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label>
            Work email
            <span className="control">
              <Mail />
              <input
                type="email"
                name="email"
                placeholder="name@organisation.com"
                autoComplete="username"
                required
              />
            </span>
          </label>
          {!forgot && (
            <>
              <Password name="password" label="Password" existing />
              <Link className="link self-end" to="/forgot-password">
                Forgot password?
              </Link>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : forgot
                ? "Send reset instructions"
                : "Sign in"}
          </button>
        </form>
      )}
      {forgot ? (
        <Link className="link text-center" to="/login">
          Back to sign in
        </Link>
      ) : (
        <p className="row text-xs">
          <ShieldCheck /> Access is restricted to authorised HMO organisations.
        </p>
      )}
    </AuthPanel>
  );
}

export function SignOut() {
  const [error, setError] = useState(false);
  return (
    <>
      <button
        onClick={async () => {
          const { error } = await client.auth.signOut({ scope: "local" });
          setError(!!error);
        }}
      >
        Sign out
      </button>
      {error && <p role="alert">Sign-out failed. Please retry.</p>}
    </>
  );
}

function Verify({ factor }: { factor: string | null }) {
  const [setup, setSetup] = useState<{
    id: string;
    qr: string;
    secret: string;
  }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function enrol() {
    setBusy(true);
    setError("");
    try {
      const { data, error } = await client.auth.mfa.enroll({
        factorType: "totp",
        issuer: "HealthProvida",
        friendlyName: "HMO " + Date.now(),
      });
      if (error) throw error;
      setSetup({
        id: data.id,
        qr: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch {
      setError("Could not start setup. Try again or contact support.");
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code"));
    const factorId = factor || setup?.id;
    if (!factorId) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await client.auth.mfa.challengeAndVerify({
        factorId,
        code,
      });
      if (error) throw error;
    } catch {
      setError(
        "Verification failed. Check your connection and use the latest six-digit code.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthPanel
      title="Two-factor authentication"
      hint={
        factor
          ? "Enter the current code from your authenticator app."
          : "Connect an authenticator app to protect your HMO workspace."
      }
    >
      {setup && (
        <>
          <img
            className="self-center"
            width="184"
            alt="Scan this code with your authenticator app"
            src={setup.qr}
          />
          <details>
            <summary>Enter a setup key instead</summary>
            <code>{setup.secret}</code>
          </details>
        </>
      )}
      {factor || setup ? (
        <form className="stack" onSubmit={verify}>
          <label>
            6-digit verification code
            <input
              className="otp"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            Verify and continue
          </button>
        </form>
      ) : (
        <button className="primary" disabled={busy} onClick={enrol}>
          Set up authenticator
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <SignOut />
    </AuthPanel>
  );
}

function Reset() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirm"))
      return setError("Passwords must match.");
    setBusy(true);
    const { error } = await client.auth.updateUser({ password });
    if (error)
      setError(
        "The reset link may have expired or the password did not meet requirements. Please retry.",
      );
    else {
      const { error: logout } = await client.auth.signOut({ scope: "local" });
      if (logout) setError("Password updated. Please sign out.");
      else navigate("/login", { replace: true });
    }
    setBusy(false);
  }
  return (
    <AuthPanel
      title="Reset password"
      hint="Choose a new password for your HealthProvida account."
    >
      <form className="stack" onSubmit={submit}>
        <Password name="password" label="New password" />
        <Password name="confirm" label="Confirm password" />
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Update password and sign out
        </button>
      </form>
      <SignOut />
    </AuthPanel>
  );
}

type Stage = "loading" | "guest" | "denied" | "error" | "verify" | "ready";
export function AuthGate({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>("loading");
  const [factor, setFactor] = useState<string | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const { pathname } = useLocation();
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    let sequence = 0;
    let previous: string | undefined;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === "USER_UPDATED") return;
      if (session && previous === session.access_token && event === "SIGNED_IN")
        return;
      previous = session?.access_token;
      const current = ++sequence;
      if (!session) {
        setStage("guest");
        return;
      }
      setStage("loading");
      // Leave the Auth callback before invoking other SDK methods.
      setTimeout(async () => {
        if (current !== sequence) return;
        try {
          const { data: allowed, error } = await client.rpc("hmo_can_sign_in");
          if (error) throw error;
          if (current !== sequence) return;
          if (!allowed) {
            setStage("denied");
            return;
          }
          const level = await client.auth.mfa.getAuthenticatorAssuranceLevel();
          if (level.error) throw level.error;
          if (current !== sequence) return;
          if (level.data.currentLevel === "aal2") {
            setStage("ready");
            return;
          }
          const result = await client.auth.mfa.listFactors();
          if (result.error) throw result.error;
          if (current !== sequence) return;
          setFactor(result.data.totp[0]?.id ?? null);
          setStage("verify");
        } catch {
          if (current === sequence) setStage("error");
        }
      }, 0);
    });
    return () => {
      ++sequence;
      subscription.unsubscribe();
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  function content() {
    if (stage === "loading")
      return (
        <div className="centre" role="status">
          Checking access…
        </div>
      );
    if (stage === "guest") {
      if (pathname === "/forgot-password") return <Login key="forgot" forgot />;
      if (pathname === "/reset-password")
        return (
          <AuthPanel
            title="Reset link unavailable"
            hint="This reset link is invalid or has expired."
          >
            <Link to="/forgot-password" className="link">
              Request another link
            </Link>
          </AuthPanel>
        );
      return pathname === "/login" ? (
        <Login key="login" forgot={false} />
      ) : (
        <Navigate to="/login" replace />
      );
    }
    if (stage === "error" || stage === "denied")
      return (
        <AuthPanel
          title={
            stage === "denied"
              ? "HMO access required"
              : "Unable to check HMO access"
          }
          hint={
            stage === "denied"
              ? "Use a verified account enrolled by your HMO administrator."
              : "Check the connection and HMO database setup."
          }
        >
          <button onClick={() => location.reload()}>Retry</button>
          <SignOut />
        </AuthPanel>
      );
    if (stage === "verify") return <Verify factor={factor} />;
    if (pathname === "/reset-password") return <Reset />;
    return children;
  }
  return (
    <>
      {!online && (
        <div className="offline" role="status">
          You are offline. Reconnect to refresh your workspace.
        </div>
      )}
      {content()}
    </>
  );
}
