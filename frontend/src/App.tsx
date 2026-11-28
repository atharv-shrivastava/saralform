import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { DashboardHome } from "@/pages/dashboard/DashboardHome";
import { ProfilePage } from "@/pages/dashboard/ProfilePage";
import { VaultPage } from "@/pages/dashboard/VaultPage";
import { DocumentReviewPage } from "@/pages/dashboard/DocumentReviewPage";
import { ConflictsPage } from "@/pages/dashboard/ConflictsPage";
import { ApplicationsPage } from "@/pages/dashboard/ApplicationsPage";
import { ExtensionPage } from "@/pages/dashboard/ExtensionPage";
import { PrivacyPage } from "@/pages/dashboard/PrivacyPage";

export function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          {/* Protected Core Platform Routes */}
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardHome />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/vault" element={<VaultPage />} />
            <Route path="/vault/:documentId" element={<DocumentReviewPage />} />
            <Route path="/review" element={<DocumentReviewPage />} />
            <Route path="/conflicts" element={<ConflictsPage />} />
            <Route path="/applications" element={<ApplicationsPage />} />
            <Route path="/extension" element={<ExtensionPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />

            {/* Backward-compatible aliases */}
            <Route path="/intelligence" element={<Navigate to="/review" replace />} />
            <Route path="/settings" element={<Navigate to="/privacy" replace />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
