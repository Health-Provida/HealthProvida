import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

interface AuthState {
  user: User | null;
  labId: string | null;
  currentLab: { name: string; address?: string; phone?: string } | null;
  staffRole: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [membership, setMembership] = useState<{
    userId: string;
    labId: string | null;
    role: string | null;
    currentLab: AuthState["currentLab"];
  } | null>(null);
  const [initial, setInitial] = useState(!!supabase);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setInitial(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    setMembership(null);
    if (supabase && user) {
      supabase
        .from("lab_staff")
        .select("lab_id, role, lab:lab_organizations(name,phone,lab_branches(address))")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("id")
        .limit(1)
        .maybeSingle()
        .then(({ data }) => {
          const lab = data?.lab as unknown as {
            name: string;
            phone: string;
            lab_branches: { address: string }[];
          } | null;
          if (active)
            setMembership({
              userId: user.id,
              labId: data ? String(data.lab_id) : null,
              role: data?.role ?? null,
              currentLab: lab
                ? { name: lab.name, phone: lab.phone, address: lab.lab_branches[0]?.address }
                : null,
            });
        });
    }
    return () => {
      active = false;
    };
  }, [user?.id]);

  const staff = membership?.userId === user?.id ? membership : null;
  const loading = initial || (!!user && !staff);
  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setMembership(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        labId: staff?.labId ?? null,
        staffRole: staff?.role ?? null,
        currentLab: staff?.currentLab ?? null,
        loading,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
