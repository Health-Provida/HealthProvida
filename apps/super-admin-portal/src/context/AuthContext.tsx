import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type AdminRole = "admin" | "super_admin";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  role: string | null;
  fullName: string | null;
  isAdmin: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ALLOWED_ROLES = new Set<string>(["admin", "super_admin"]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const initRef = useRef(false);

  const loadProfileRole = useCallback(async (userId: string) => {
    if (!supabase) {
      setRole(null);
      setFullName(null);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("role, full_name")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("[AdminAuth] Failed to query profiles:", error.message);
        setRole(null);
        setFullName(null);
        return;
      }

      setRole(data?.role ?? null);
      setFullName(data?.full_name ?? null);
    } catch (err) {
      console.error("[AdminAuth] Profile lookup exception:", err);
      setRole(null);
      setFullName(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setInitialLoading(false);
      return;
    }

    if (initRef.current) return;
    initRef.current = true;

    const initAuth = async () => {
      try {
        const {
          data: { session: currentSession },
        } = await supabase!.auth.getSession();
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user) {
          await loadProfileRole(currentSession.user.id);
        }
      } catch (err) {
        console.error("[AdminAuth] Failed to initialize session:", err);
      } finally {
        setInitialLoading(false);
      }
    };

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);

      if (newSession?.user) {
        await loadProfileRole(newSession.user.id);
      } else {
        setRole(null);
        setFullName(null);
      }

      if (event === "SIGNED_OUT") {
        setRole(null);
        setFullName(null);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [loadProfileRole]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRole(null);
    setFullName(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      role,
      fullName,
      isAdmin: role !== null && ALLOWED_ROLES.has(role),
      loading: initialLoading || profileLoading,
      signOut,
    }),
    [user, session, role, fullName, initialLoading, profileLoading, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
