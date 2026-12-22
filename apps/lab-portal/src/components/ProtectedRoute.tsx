import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { verified, labId, loading, owner } = useAuth();
  const { pathname, search } = useLocation();
  if (loading)
    return (
      <p className="p-8" role="status">
        Checking laboratory access…
      </p>
    );
  if (!verified)
    return <Navigate replace to={"/login?next=" + encodeURIComponent(pathname + search)} />;
  if (!labId) return <Navigate replace to="/register" />;
  if (!owner && /^\/(payouts|growth|reviews|tests)(\/|$)/.test(pathname))
    return <Navigate replace to="/dashboard" />;
  return <>{children}</>;
}
