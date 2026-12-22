import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { edge, message } from "@/lib/lab-workflow";
import { Microscope } from "lucide-react";
import "./onboarding.css";

export default function Login() {
  const [params] = useSearchParams();
  const next = params.get("next") || "/dashboard";
  const applying = next === "register";
  const { verified, refreshAccess } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enrol, setEnrol] = useState(false);
  const [step, setStep] = useState<"credentials" | "email" | "verify">("credentials");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (verified)
    return (
      <Navigate
        replace
        to={
          applying
            ? "/register"
            : /^\/[a-z0-9/-]+(?:\?confirm=1)?$/i.test(next) && !next.startsWith("//")
              ? next
              : "/dashboard"
        }
      />
    );
  async function submit(resend = false) {
    if (busy || !supabase) return;
    setError("");
    setBusy(true);
    try {
      const auth = supabase.auth;
      if (enrol && (step === "credentials" || (resend && step === "email"))) {
        const { error } = await auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: applying },
        });
        if (error) throw error;
        setStep("email");
      } else if (step === "verify") {
        await edge(
          "lab-access",
          resend ? { action: "send", resend: true } : { action: "verify", code },
        );
        if (!resend) await refreshAccess();
      } else {
        if (step === "email") {
          const { error } = await auth.verifyOtp({
            email: email.trim(),
            token: code,
            type: "email",
          });
          if (error) throw error;
          const changed = await auth.updateUser({ password });
          if (changed.error) throw changed.error;
        }
        const { error } = await auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setStep("verify");
        setPassword("");
        await edge("lab-access", { action: "send" });
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      setCode("");
    }
  }
  return (
    <div className="onboard grid place-items-center px-5 py-10">
      <main className="w-full max-w-md">
        <Link to="/">
          <img
            className="mx-auto mb-8 w-48"
            src={import.meta.env.BASE_URL + "health-provida-logo.png"}
            alt="HealthProvida"
          />
        </Link>
        <article className="shadow-sm">
          <Microscope className="text-primary" size={32} />
          <h1 className="text-2xl">
            {step === "email"
              ? "Verify your email"
              : step === "verify"
                ? "Check your inbox"
                : enrol
                  ? "Set a password"
                  : applying
                    ? "Sign in to register your laboratory"
                    : "Laboratory sign in"}
          </h1>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {step === "credentials" ? (
              <>
                <label>
                  Email address
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label>
                  {enrol ? "New password" : "Password"}
                  <input
                    type="password"
                    required
                    minLength={enrol ? 10 : 1}
                    autoComplete={enrol ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                {enrol && (
                  <p>
                    Use at least 10 characters. Verify your email first, then enter a fresh code for
                    laboratory access.
                  </p>
                )}
              </>
            ) : (
              <>
                <p>Enter the six-digit code sent to {email}. It expires in 10 minutes.</p>
                <label>
                  Verification code
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    pattern="[0-9]{6}"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>
              </>
            )}
            {error && (
              <span role="alert" className="text-destructive">
                {error}
              </span>
            )}
            {!supabase && <p role="alert">Sign-in is unavailable. Try again later.</p>}
            <button className="action" disabled={!supabase || busy}>
              {busy
                ? "Please wait…"
                : step === "credentials"
                  ? "Send verification code"
                  : step === "email"
                    ? "Verify and set password"
                    : "Verify and sign in"}
            </button>
            {step === "credentials" ? (
              <button
                type="button"
                onClick={() => {
                  setEnrol(!enrol);
                  setError("");
                  setPassword("");
                }}
              >
                {enrol
                  ? "Use your password"
                  : applying
                    ? "Create an account or set a password"
                    : "Set or reset your password"}
              </button>
            ) : (
              <>
                <button type="button" disabled={busy} onClick={() => void submit(true)}>
                  Resend code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("credentials");
                    setPassword("");
                    setError("");
                  }}
                >
                  Use a different email
                </button>
              </>
            )}
            <Link className="text-center" to={applying ? "/" : "/register"}>
              {applying ? "Back to overview" : "Register your laboratory"}
            </Link>
          </form>
        </article>
      </main>
    </div>
  );
}
