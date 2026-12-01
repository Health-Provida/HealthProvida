import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ScrollToTop from '@/components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import MobileBottomNav from '@/components/MobileBottomNav';
import { AuthProvider } from '@/context/AuthContext';
import { FavoritesProvider } from '@/context/FavoritesContext';
import { ClinicsProvider } from '@/context/ClinicsContext';
import { BookingProvider } from '@/context/BookingContext';

// ─── Critical-path pages (eager) ────────────────────────────────
import HomePage from '@/pages/HomePage';
import LoginPage from '@/pages/LoginPage';
import AuthConfirmPage from '@/pages/AuthConfirmPage';

// ─── Lazy-loaded pages ──────────────────────────────────────────
const AboutPage = lazy(() => import('@/pages/AboutPage'));
const ServicesPage = lazy(() => import('@/pages/ServicesPage'));
const JoinProviderPage = lazy(() => import('@/pages/JoinProviderPage'));
const JoinLabPage = lazy(() => import('@/pages/JoinLabPage'));
const ContactPage = lazy(() => import('@/pages/ContactPage'));
const ClinicPage = lazy(() => import('@/pages/ClinicPage'));
const ClinicPhotosPage = lazy(() => import('@/pages/ClinicPhotosPage'));
const MapPage = lazy(() => import('@/pages/MapPage'));
const FavoritesPage = lazy(() => import('@/pages/FavoritesPage'));
const HelpCenterPage = lazy(() => import('@/pages/HelpCenterPage'));
const WriteReviewPage = lazy(() => import('@/pages/WriteReviewPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const LabResultsPage = lazy(() => import('@/pages/LabResultsPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));
const SearchPage = lazy(() => import('@/pages/SearchPage'));
const AppointmentsPage = lazy(() => import('@/pages/AppointmentsPage'));
const MessagesPage = lazy(() => import('@/pages/MessagesPage'));
const BookingPage = lazy(() => import('@/pages/BookingPage'));
const EmergencyAEPage = lazy(() => import('@/pages/EmergencyAEPage'));
const EmergencyTriagePage = lazy(() => import('@/pages/EmergencyTriagePage'));
const TermsPage = lazy(() => import('@/pages/TermsPage'));
const PrivacyPage = lazy(() => import('@/pages/PrivacyPage'));
const PaymentTermsPage = lazy(() => import('@/pages/PaymentTermsPage'));
const NonDiscriminationPage = lazy(() => import('@/pages/NonDiscriminationPage'));

// ─── Embedded portal routers (eager — they handle their own lazy loading) ──
import AdminRouter from '@/pages/admin/AdminRouter';
import ProviderRouter from '@/pages/provider/ProviderRouter';
import LabRouter from '@/pages/lab/LabRouter';

// ─── Page loader fallback ───────────────────────────────────────
function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
        <p className="text-sm text-gray-500">Loading…</p>
      </div>
    </div>
  );
}


function App() {
  return (
    <AuthProvider>
      <ClinicsProvider>
        <FavoritesProvider>
          <BookingProvider>
          <div className="min-h-screen bg-gradient-to-br from-blue-50 via-green-50 to-teal-50 flex flex-col">
            <ScrollToTop />
            <MobileBottomNav />
            <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Auth pages — no header/footer */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/auth/confirm" element={<AuthConfirmPage />} />

              {/* Redirects for removed pages */}
              <Route path="/signup" element={<Navigate to="/login" replace />} />
              <Route path="/forgot-password" element={<Navigate to="/login" replace />} />
              <Route path="/reset-password" element={<Navigate to="/login" replace />} />
              <Route path="/verify-email" element={<Navigate to="/login" replace />} />

              {/* Admin panel — its own layout, protected */}
              <Route
                path="/admin/*"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <AdminRouter />
                  </ProtectedRoute>
                }
              />

              {/* Provider dashboard — its own layout, protected */}
              <Route
                path="/provider/*"
                element={
                  <ProtectedRoute requiredRole="provider">
                    <ProviderRouter />
                  </ProtectedRoute>
                }
              />

              {/* Laboratory portal — its own layout, requires auth only (lab_staff checked inside) */}
              <Route
                path="/lab/*"
                element={
                  <ProtectedRoute>
                    <LabRouter />
                  </ProtectedRoute>
                }
              />

              {/* Standalone pages (no header/footer) */}
              <Route path="/clinic/:slug/photos" element={<ClinicPhotosPage />} />
              <Route path="/clinic/:slug/book" element={<BookingPage />} />
              <Route path="/clinic/:slug/emergency" element={<EmergencyAEPage />} />
              <Route path="/emergency" element={<EmergencyTriagePage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/join-provider" element={<ProtectedRoute><JoinProviderPage /></ProtectedRoute>} />
              <Route path="/join-lab" element={<ProtectedRoute><JoinLabPage /></ProtectedRoute>} />

              {/* Public pages with header/footer */}
              <Route path="*" element={
                <>
                  <Header />
                  <main className="flex-grow">
                    <Suspense fallback={<PageLoader />}>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/search" element={<SearchPage />} />
                      <Route path="/about" element={<AboutPage />} />
                      <Route path="/services" element={<ServicesPage />} />
                      <Route path="/contact" element={<ContactPage />} />
                      <Route path="/clinic/:slug" element={<ClinicPage />} />
                      <Route path="/favorites" element={<FavoritesPage />} />
                      <Route path="/help" element={<HelpCenterPage />} />
                      <Route path="/clinic/:slug/review" element={<WriteReviewPage />} />
                      <Route path="/appointments" element={
                        <ProtectedRoute>
                          <AppointmentsPage />
                        </ProtectedRoute>
                      } />
                      <Route path="/messages" element={
                        <ProtectedRoute>
                          <MessagesPage />
                        </ProtectedRoute>
                      } />
                      <Route path="/profile" element={
                        <ProtectedRoute>
                          <ProfilePage />
                        </ProtectedRoute>
                      } />
                      <Route path="/results" element={
                        <ProtectedRoute>
                          <LabResultsPage />
                        </ProtectedRoute>
                      } />
                      {/* Legal pages */}
                      <Route path="/terms" element={<TermsPage />} />
                      <Route path="/privacy" element={<PrivacyPage />} />
                      <Route path="/payment-terms" element={<PaymentTermsPage />} />
                      <Route path="/non-discrimination" element={<NonDiscriminationPage />} />
                      {/* 404 catch-all */}
                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                    </Suspense>
                  </main>
                  <Footer />
                </>
              } />
            </Routes>
            </Suspense>
            <Toaster />
          </div>
          </BookingProvider>
        </FavoritesProvider>
      </ClinicsProvider>
    </AuthProvider>
  );
}

export default App;
