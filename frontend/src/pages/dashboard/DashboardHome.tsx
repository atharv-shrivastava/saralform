import React, { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  FolderLock,
  FileCheck2,
  FileSpreadsheet,
  GitCompareArrows,
  ArrowUpRight,
  Upload,
  FileText,
  AlertCircle,
  UserCheck,
  RefreshCw,
  CheckCircle2,
  Puzzle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import apiClient, { extractApiError, unwrapData } from "@/lib/api";
import type {
  ApplicationRecordItem,
  MeSummary,
  VaultDocument,
} from "@/types";

interface OutletCtx {
  summary: MeSummary | null;
  refreshSummary: () => Promise<void>;
}

function docStatusBadge(status: VaultDocument["status"]) {
  switch (status) {
    case "COMPLETED":
      return <Badge variant="success">Completed</Badge>;
    case "REVIEW_REQUIRED":
    case "PARTIALLY_EXTRACTED":
      return <Badge variant="warning">Review Required</Badge>;
    case "PROCESSING":
    case "UPLOADED":
      return <Badge variant="secondary">{status === "UPLOADED" ? "Queued" : "Processing"}</Badge>;
    case "FAILED":
      return <Badge variant="error">Failed</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export function DashboardHome() {
  const { user } = useAuth();
  const outlet = useOutletContext<OutletCtx | undefined>();
  const [me, setMe] = useState<MeSummary | null>(outlet?.summary || null);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [applications, setApplications] = useState<ApplicationRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meRes, docsRes, appsRes] = await Promise.all([
        apiClient.get("/me"),
        apiClient.get("/documents"),
        apiClient.get("/applications"),
      ]);
      setMe(unwrapData<MeSummary>(meRes.data));
      setDocuments(unwrapData<{ documents: VaultDocument[] }>(docsRes.data).documents);
      setApplications(
        unwrapData<{ applications: ApplicationRecordItem[] }>(appsRes.data).applications
      );
      if (outlet?.refreshSummary) {
        await outlet.refreshSummary();
      }
    } catch (err) {
      setError(extractApiError(err, "Unable to load workspace overview.").message);
    } finally {
      setLoading(false);
    }
  }, [outlet]);

  useEffect(() => {
    loadDashboard();
  }, []);

  const displayName =
    me?.user.fullName || user?.fullName || user?.full_name || "Applicant";

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Could not load dashboard</h2>
            <p className="text-sm text-slate-500 mt-1">{error}</p>
          </div>
          <Button onClick={loadDashboard} variant="outline" size="sm">
            <RefreshCw className="w-4 h-4 mr-2" /> Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const counts = me?.counts;
  const profileSummary = me?.profileSummary;
  const recentDocs = documents.slice(0, 5);
  const activeApps = applications
    .filter((a) => a.status !== "COMPLETED" && a.status !== "ABANDONED")
    .slice(0, 4);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-gradient-to-r from-primary to-secondary rounded-2xl text-white shadow-floating">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {displayName}
          </h1>
          <p className="text-indigo-100 text-sm mt-1">
            {counts && counts.documentsTotal === 0
              ? "Start by completing your reusable General Profile or uploading a document to your private vault."
              : `Profile ${profileSummary?.completenessPercent || 0}% complete • ${
                  counts?.pendingReviewItems || 0
                } field(s) awaiting review • ${counts?.missingDocumentReminders || 0} missing document reminder(s).`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/vault">
            <Button
              variant="secondary"
              size="sm"
              className="bg-white/15 hover:bg-white/25 text-white border-0"
            >
              <Upload className="w-4 h-4 mr-1.5" /> Upload Document
            </Button>
          </Link>
          <Link to="/profile">
            <Button size="sm" className="bg-white text-primary hover:bg-slate-100 shadow-subtle">
              Edit Profile
            </Button>
          </Link>
        </div>
      </div>

      {counts && counts.openConflicts > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <GitCompareArrows className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                {counts.openConflicts} conflicting profile value
                {counts.openConflicts > 1 ? "s" : ""} need your decision
              </p>
              <p className="text-xs text-amber-700 mt-0.5">
                FormSaathi never overwrites verified General Profile values automatically.
              </p>
            </div>
          </div>
          <Link to="/conflicts">
            <Button size="sm" variant="outline" className="border-amber-300 text-amber-900 hover:bg-amber-100">
              Resolve Conflicts
            </Button>
          </Link>
        </div>
      )}

      {/* Status Overview Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Link to="/profile" className="block">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Profile Completeness
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {profileSummary?.completenessPercent ?? 0}%
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
                  <UserCheck className="w-5 h-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {profileSummary?.verifiedFields ?? 0} verified of{" "}
                {profileSummary?.totalGeneralFields ?? 0} reusable fields
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/review" className="block">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Items Awaiting Review
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {counts?.pendingReviewItems ?? 0}
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <FileCheck2 className="w-5 h-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {counts?.documentsPendingReview ?? 0} document(s) in review state
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/vault" className="block">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Private Vault Docs
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {counts?.documentsTotal ?? 0}
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-sky-50 text-accent flex items-center justify-center">
                  <FolderLock className="w-5 h-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {counts?.documentsProcessing ?? 0} processing • {counts?.documentsFailed ?? 0} failed
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/applications" className="block">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Active Applications
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {counts?.activeApplications ?? 0}
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {counts?.missingDocumentReminders ?? 0} missing document reminder(s)
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Active Applications */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Active Applications &amp; Missing Document Checks
            </h2>
            <Link
              to="/applications"
              className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center"
            >
              Manage all <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </Link>
          </div>

          {activeApps.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  No active applications tracked yet
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Create an application tracker with a checklist to check which required documents are already in your vault and which are missing.
                </p>
                <Link to="/applications" className="inline-block">
                  <Button size="sm">Create Application Tracker</Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {activeApps.map((app) => (
                <Card key={app.id}>
                  <CardContent className="p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                            {app.name}
                          </h3>
                          <Badge variant="primary">{app.status.replace(/_/g, " ")}</Badge>
                        </div>
                        {app.portalUrl && (
                          <p className="text-xs text-slate-500 mt-0.5 truncate max-w-md">
                            {app.portalUrl}
                          </p>
                        )}
                      </div>
                      {app.dueDate && (
                        <span className="text-xs text-slate-500">Due: {app.dueDate}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
                      {app.checklistSummary.missing > 0 ? (
                        <span className="text-amber-700 font-medium flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-500" />
                          {app.checklistSummary.missing} missing document(s) out of{" "}
                          {app.checklistSummary.total}
                        </span>
                      ) : app.checklistSummary.total > 0 ? (
                        <span className="text-emerald-700 font-medium flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          {app.checklistSummary.available} / {app.checklistSummary.total} checklist items available
                        </span>
                      ) : (
                        <span className="text-slate-500">No checklist items attached yet</span>
                      )}

                      <Link to="/applications">
                        <Button variant="secondary" size="sm" className="h-7 text-xs">
                          Open Tracker
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Recent Documents + Extension Shortcut */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Recent Vault Documents</h2>
            <Link
              to="/vault"
              className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center"
            >
              Open Vault <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </Link>
          </div>

          <Card>
            <CardContent className="p-4">
              {recentDocs.length === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <FolderLock className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    Your document vault is empty
                  </p>
                  <p className="text-xs text-slate-500">
                    Upload a PDF, image, DOCX, XLSX, or TXT document to begin.
                  </p>
                  <Link to="/vault" className="inline-block">
                    <Button size="sm" variant="secondary">
                      Upload First Document
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentDocs.map((doc) => (
                    <Link
                      key={doc.id}
                      to={`/vault/${doc.id}`}
                      className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3 hover:bg-slate-50/70 rounded-lg px-1.5 -mx-1.5 transition-colors"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {doc.title}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {doc.category} • {doc.candidateCount ?? 0} extracted field(s)
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0">{docStatusBadge(doc.status)}</div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-slate-900 text-white border-slate-800">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold">
                <Puzzle className="w-4 h-4" />
                Browser Extension Pairing
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Install the Chrome/Edge MV3 extension and generate a one-time pairing code so only your approved General Profile values are suggested on supported forms.
              </p>
              <Link to="/extension" className="inline-block">
                <Button size="sm" className="bg-white text-slate-900 hover:bg-slate-100 h-8 text-xs">
                  Open Extension Onboarding
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
