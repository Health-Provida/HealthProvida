import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, Shield } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { BRAND } from "@/lib/brand";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { user, isAdmin, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const locationState = location.state as
    | { from?: { pathname: string }; unauthorized?: boolean }
    | null;
  const redirectTarget = locationState?.from?.pathname ?? "/";

  useEffect(() => {
    if (!authLoading && user && isAdmin) {
      navigate(redirectTarget, { replace: true });
    }
  }, [authLoading, user, isAdmin, navigate, redirectTarget]);

  useEffect(() => {
    if (!authLoading && user && !isAdmin && locationState?.unauthorized) {
      setError(
        "Access denied. This console is restricted to admin and super_admin accounts.",
      );
    }
  }, [authLoading, user, isAdmin, locationState]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    if (!supabase) {
      setError(
        "Supabase client is not configured. Check your VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY environment variables.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setSubmitting(false);
        return;
      }

      if (!data.user) {
        setError("Authentication failed. Please try again.");
        setSubmitting(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (
        profileError ||
        !profile ||
        (profile.role !== "admin" && profile.role !== "super_admin")
      ) {
        await supabase.auth.signOut();
        setError(
          "Access denied. Your account does not have administrator privileges.",
        );
        setSubmitting(false);
        return;
      }

      // Navigation is handled cleanly once AuthContext picks up the verified session.
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="px-6 py-5">
        <div className="flex items-center gap-2.5 text-foreground">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Shield className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold">{BRAND} Admin</span>
            <span className="block text-[11px] text-muted-foreground">
              Super Admin Governance Console
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">
          <Card className="overflow-hidden shadow-lg">
            <div className="h-1.5 bg-gradient-to-r from-primary via-primary/70 to-brand-blue" />

            <CardHeader className="pb-3 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
                <Shield className="h-7 w-7" />
              </div>
              <CardTitle className="text-2xl">{BRAND} Admin</CardTitle>
              <CardDescription>
                Sign in with your administrator credentials to access the governance console.
              </CardDescription>
            </CardHeader>

            <CardContent>
              {error ? (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="flex-1">
                    <p>{error}</p>
                    {user && !isAdmin ? (
                      <button
                        type="button"
                        onClick={() => void signOut().then(() => setError(""))}
                        className="mt-1.5 text-xs font-medium underline hover:no-underline"
                      >
                        Sign out current session
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-email">Email address</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="admin-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError("");
                      }}
                      placeholder="admin@healthprovida.ng"
                      autoComplete="email"
                      autoFocus
                      required
                      disabled={submitting}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-password">Password</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="admin-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError("");
                      }}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                      disabled={submitting}
                      className="pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in…
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>
              </form>

              <p className="mt-6 text-center text-xs text-muted-foreground">
                Protected by role-based access control. Authorized {BRAND} personnel only.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
