import { Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Loader2 } from "lucide-react";

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, labId, signOut, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!labId)
    return (
      <main className="mx-auto max-w-lg p-8">
        <h1 className="text-xl font-bold">Laboratory access</h1>
        <p className="my-4">
          No active staff assignment was found. If you applied, you can access the dashboard once
          your laboratory is approved.
        </p>
        <button className="mr-6 underline" onClick={() => window.location.reload()}>
          Check access again
        </button>
        <button onClick={signOut}>Sign out</button>
      </main>
    );
  return <>{children}</>;
}
