import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

interface AuthState {
  user: User | null;
  labId: string | null;
  staffRole: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [labId, setLabId] = useState<string | null>(null);
  const [staffRole, setStaffRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) loadLabStaff(session.user.id);
      else setLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        if (session?.user) loadLabStaff(session.user.id);
        else {
          setLabId(null);
          setStaffRole(null);
          setLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  async function loadLabStaff(userId: string) {
    if (!supabase) return;
    const { data } = await supabase
      .from("lab_staff")
      .select("lab_id, role")
      .eq("user_id", userId)
      .limit(1)
      .single();
    setLabId(data?.lab_id ?? null);
    setStaffRole(data?.role ?? null);
    setLoading(false);
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setLabId(null);
    setStaffRole(null);
  }

  return (
    <AuthContext.Provider value={{ user, labId, staffRole, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
