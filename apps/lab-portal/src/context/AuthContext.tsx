import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { edge, rpc, type Branch } from "@/lib/lab-workflow";
import type { User } from "@supabase/supabase-js";

type Membership = {
  labId: string;
  role: string;
  owner: boolean;
  name: string;
  branches: Branch[] | null;
  expires: string;
  phone?: string;
};
type Identity = { verified: boolean; membership: Membership | null };
function useSession() {
  const cache = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [initial, setInitial] = useState(!!supabase);
  useEffect(() => {
    const sub = supabase?.auth.onAuthStateChange((event, session) => {
      if (!session || event === "SIGNED_OUT") cache.clear();
      setUser(session?.user ?? null);
      setInitial(false);
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [cache]);
  const identity = useQuery({
    queryKey: ["lab-access", user?.id],
    queryFn: () => rpc<Identity>("lab_identity"),
    enabled: !!user,
    refetchInterval: 30000,
    retry: 1,
    gcTime: 0,
  });
  const verified = !!user && !!identity.data?.verified && !identity.error;
  const staff = verified ? identity.data?.membership : null;
  const branches = staff?.branches ?? [];
  const signOut = useCallback(async () => {
    cache.clear();
    setUser(null);
    const forget = () => {
      const key =
        "sb-" + new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split(".")[0] + "-auth-token";
      for (const suffix of ["", "-code-verifier", "-user"]) localStorage.removeItem(key + suffix);
      location.replace(import.meta.env.BASE_URL + "login");
    };
    if (!navigator.onLine) {
      forget();
      return;
    }
    try {
      await edge("lab-access", { action: "logout" }).catch(() => {});
      const result = await supabase?.auth.signOut({ scope: "local" });
      if (result?.error) forget();
    } catch {
      forget();
    }
    cache.clear();
  }, [cache]);
  useEffect(() => {
    if (!verified) return;
    let last = Date.now(),
      ping = 0;
    const active = () => {
      const now = Date.now();
      if (now - last >= 43200000) {
        void signOut();
        return;
      }
      last = now;
      if (now - ping < 60000) return;
      ping = now;
      void edge<{ ok: boolean }>("lab-access", { action: "active" })
        .then((r) => {
          if (!r.ok) void signOut();
        })
        .catch(() => {});
    };
    const timer = setInterval(() => {
      if (Date.now() - last >= 43200000) void signOut();
    }, 30000);
    window.addEventListener("keydown", active);
    window.addEventListener("pointerdown", active);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", active);
      window.removeEventListener("pointerdown", active);
    };
  }, [verified, user?.id, signOut]);
  return {
    user,
    verified,
    branches,
    owner: !!staff?.owner,
    labId: staff?.labId ?? null,
    staffRole: staff?.role ?? null,
    currentLab: staff ? { ...staff, address: branches[0]?.address } : null,
    loading: initial || (!!user && identity.isLoading),
    signOut,
    refreshAccess: () => cache.invalidateQueries({ queryKey: ["lab-access"] }),
  };
}
const AuthContext = createContext<ReturnType<typeof useSession> | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext.Provider value={useSession()}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw Error("Auth provider required");
  return ctx;
}
