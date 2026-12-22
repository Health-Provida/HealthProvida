import { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import Landing from "@/pages/Landing";
const Register = lazy(() => import("@/pages/Register"));
import { LabProvider } from "@/lib/lab-store";
import ProtectedRoute from "@/components/ProtectedRoute";
import Login from "@/pages/Login";

// ─── Lazy-loaded dashboard pages ────────────────────────────────
const Owner = lazy(() => import("@/pages/Owner"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const OrdersIndex = lazy(() => import("@/pages/OrdersIndex"));
const OrderDetail = lazy(() => import("@/pages/OrderDetail"));
const Samples = lazy(() => import("@/pages/Samples"));
const ResultsIndex = lazy(() => import("@/pages/ResultsIndex"));
const ResultDetail = lazy(() => import("@/pages/ResultDetail"));
const Tests = lazy(() => import("@/pages/Tests"));
const Patients = lazy(() => import("@/pages/Patients"));
const Profile = lazy(() => import("@/pages/Profile"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const Settings = lazy(() => import("@/pages/Settings"));
const NotFound = lazy(() => import("@/pages/NotFound"));

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/register"
        element={
          <Suspense fallback={<PageLoader />}>
            <Register />
          </Suspense>
        }
      />
      <Route path="/login" element={<Login />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <LabProvider>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/payouts" element={<Owner page="Payouts" />} />
                  <Route path="/reviews" element={<Owner page="Reviews" />} />
                  <Route path="/growth" element={<Owner page="Growth" />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/orders" element={<OrdersIndex />} />
                  <Route path="/orders/:orderId" element={<OrderDetail />} />
                  <Route path="/samples" element={<Samples />} />
                  <Route path="/results" element={<ResultsIndex />} />
                  <Route path="/results/:resultId" element={<ResultDetail />} />
                  <Route path="/tests" element={<Tests />} />
                  <Route path="/patients" element={<Patients />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </LabProvider>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
