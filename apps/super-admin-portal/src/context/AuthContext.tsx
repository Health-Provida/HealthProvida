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
  useEffect(() => {
    if (!supabase) {
      setInitialLoading(false);
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setUser(next?.user ?? null);
      setInitialLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const [profileId, setProfileId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setRole(null);
    setFullName(null);
    setProfileId(null);
    setProfileLoading(Boolean(user));
    if (user && supabase) {
      supabase
        .from("profiles")
        .select("role,full_name,status")
        .eq("id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (!active) return;
          setRole(data?.status === "active" ? data.role : null);
          setFullName(data?.full_name ?? null);
          setProfileId(user.id);
          setProfileLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [user?.id]);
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
      loading: initialLoading || profileLoading || (!!user && profileId !== user.id),
      signOut,
    }),
    [profileId, user, session, role, fullName, initialLoading, profileLoading, signOut],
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
