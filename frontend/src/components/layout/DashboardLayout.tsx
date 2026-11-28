import React, { useCallback, useEffect, useState } from "react";
import { Outlet, Navigate, Link, useLocation } from "react-router-dom";
import { Menu, ShieldCheck } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { useAuth } from "@/hooks/useAuth";
import apiClient, { unwrapData } from "@/lib/api";
import type { MeSummary } from "@/types";

export function DashboardLayout() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [summary, setSummary] = useState<MeSummary | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      const res = await apiClient.get("/me");
      setSummary(unwrapData<MeSummary>(res.data));
    } catch {
      // Handled per-page if backend is unreachable
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshSummary();
    }
  }, [user, refreshSummary]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!user) {
    const returnTo = location.pathname + location.search;
    return <Navigate to={`/login?redirect=${encodeURIComponent(returnTo)}`} replace />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        openConflictsCount={summary?.counts.openConflicts || 0}
        pendingReviewCount={summary?.counts.pendingReviewItems || 0}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Workspace</span>
              <span className="text-slate-300">/</span>
              <span className="text-xs font-semibold text-slate-800">
                Private Vault &amp; Forms
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {summary && summary.counts.openConflicts > 0 && (
              <Link
                to="/conflicts"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
              >
                {summary.counts.openConflicts} conflict{summary.counts.openConflicts > 1 ? "s" : ""} to review
              </Link>
            )}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              User-Controlled (No Auto-Submit)
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <Outlet context={{ summary, refreshSummary }} />
          </div>
        </main>
      </div>
    </div>
  );
}
