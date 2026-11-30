import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-muted border-t-primary" />
          <p className="text-sm font-medium text-muted-foreground">
            Verifying administrator session…
          </p>
        </div>
      </div>
    );
  }

  const isAuthorized = !!user && (role === "admin" || role === "super_admin");

  if (!isAuthorized) {
    return (
      <Navigate
        to="/login"
        state={{ from: location, unauthorized: !!user }}
        replace
      />
    );
  }

  return <>{children}</>;
}
