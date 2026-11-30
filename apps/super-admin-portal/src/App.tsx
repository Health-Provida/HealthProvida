import { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import ProtectedRoute from "@/components/ProtectedRoute";

const Login = lazy(() => import("@/pages/Login"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const ProvidersIndex = lazy(() => import("@/pages/ProvidersIndex"));
const ProviderDetail = lazy(() => import("@/pages/ProviderDetail"));
const Verification = lazy(() => import("@/pages/Verification"));
const Tariffs = lazy(() => import("@/pages/Tariffs"));
const QualityAudit = lazy(() => import("@/pages/QualityAudit"));
const HmoManagement = lazy(() => import("@/pages/HmoManagement"));
const Users = lazy(() => import("@/pages/Users"));
const ReviewModeration = lazy(() => import("@/pages/ReviewModeration"));
const ContactMessages = lazy(() => import("@/pages/ContactMessages"));
const AuditLog = lazy(() => import("@/pages/AuditLog"));
const PhotoModeration = lazy(() => import("@/pages/PhotoModeration"));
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

function DashboardLayout() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="providers" element={<ProvidersIndex />} />
            <Route path="providers/:providerId" element={<ProviderDetail />} />
            <Route path="verification" element={<Verification />} />
            <Route path="tariffs" element={<Tariffs />} />
            <Route path="quality-audit" element={<QualityAudit />} />
            <Route path="hmo-management" element={<HmoManagement />} />
            <Route path="users" element={<Users />} />
            <Route path="review-moderation" element={<ReviewModeration />} />
            <Route path="contact-messages" element={<ContactMessages />} />
            <Route path="audit-log" element={<AuditLog />} />
            <Route path="photo-moderation" element={<PhotoModeration />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={<DashboardLayout />} />
      </Routes>
    </Suspense>
  );
}
