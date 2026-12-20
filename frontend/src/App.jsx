import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import { DialogProvider } from './context/DialogContext';
import Navbar from './components/Navbar';

import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import PackagesPage from './pages/PackagesPage';
import PackageDetailPage from './pages/PackageDetailPage';
import PackageFormPage from './pages/PackageFormPage';
import BusinessesPage from './pages/BusinessesPage';
import BusinessDetailPage from './pages/BusinessDetailPage';
import BusinessDashboardPage from './pages/BusinessDashboardPage';
import BusinessStatsPage from './pages/BusinessStatsPage';
import OrdersPage from './pages/OrdersPage';
import OrderDetailPage from './pages/OrderDetailPage';
import ProfilePage from './pages/ProfilePage';
import ConsumersPage from './pages/ConsumersPage';
import ConsumerDetailPage from './pages/ConsumerDetailPage';
import CategoriesPage from './pages/CategoriesPage';
import BusinessTypesPage from './pages/BusinessTypesPage';
import ImpactPage from './pages/ImpactPage';

// `role` may be a single role or a list of roles (any of them grants access)
function ProtectedRoute({ children, role }) {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ textAlign: 'center', padding: '50px' }}>Loading...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  const allowed = role ? (Array.isArray(role) ? role : [role]) : null;
  if (allowed && !allowed.some((r) => user?.roles?.includes(r))) {
    return <Navigate to="/packages" replace />;
  }
  return children;
}

function AppContent() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <main className="eco-main" style={{ flex: 1 }}>
        <div className="container">
          <Routes>
            {/* Public / Generic */}
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/packages" element={<PackagesPage />} />
            <Route path="/packages/:id" element={<PackageDetailPage />} />

            {/* Business / Admin Package Form */}
            <Route
              path="/packages/new"
              element={
                <ProtectedRoute role="ROLE_BUSINESS">
                  <PackageFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/packages/:id/edit"
              element={
                <ProtectedRoute role={['ROLE_BUSINESS', 'ROLE_ADMIN']}>
                  <PackageFormPage />
                </ProtectedRoute>
              }
            />

            {/* Businesses */}
            <Route path="/businesses" element={<BusinessesPage />} />
            <Route path="/businesses/:id" element={<BusinessDetailPage />} />
            <Route
              path="/businesses/:id/dashboard"
              element={
                <ProtectedRoute role={['ROLE_BUSINESS', 'ROLE_ADMIN']}>
                  <BusinessDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/business/dashboard"
              element={
                <ProtectedRoute role="ROLE_BUSINESS">
                  <BusinessDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/businesses/:id/stats"
              element={
                <ProtectedRoute role={['ROLE_BUSINESS', 'ROLE_ADMIN']}>
                  <BusinessStatsPage />
                </ProtectedRoute>
              }
            />

            {/* Impact */}
            <Route path="/impact" element={<ImpactPage />} />

            {/* Orders */}
            <Route
              path="/orders"
              element={
                <ProtectedRoute>
                  <OrdersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/orders/:id"
              element={
                <ProtectedRoute>
                  <OrderDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Consumer / User Profile */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            {/* Admin Management */}
            <Route
              path="/consumers"
              element={
                <ProtectedRoute role="ROLE_ADMIN">
                  <ConsumersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/consumers/:id"
              element={
                <ProtectedRoute role="ROLE_ADMIN">
                  <ConsumerDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/categories"
              element={
                <ProtectedRoute role="ROLE_ADMIN">
                  <CategoriesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/business-types"
              element={
                <ProtectedRoute role="ROLE_ADMIN">
                  <BusinessTypesPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>

      <footer style={{ borderTop: '1px solid var(--border)', padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        <div className="container">
          🌿 EcoRescue Cloud Computing Platform • Reducing Food Waste, Saving the Planet
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DialogProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </DialogProvider>
    </BrowserRouter>
  );
}
