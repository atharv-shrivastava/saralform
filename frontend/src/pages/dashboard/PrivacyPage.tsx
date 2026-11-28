import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Download,
  Trash2,
  KeyRound,
  Activity,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import apiClient, { extractApiError, unwrapData } from "@/lib/api";
import type { PrivacyOverviewPayload } from "@/types";

export function PrivacyPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<PrivacyOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadPrivacy = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/privacy/overview");
      setOverview(unwrapData<PrivacyOverviewPayload>(res.data));
    } catch (err) {
      setError(extractApiError(err, "Unable to load Privacy Centre.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPrivacy();
  }, [loadPrivacy]);

  const handleRevokeSession = async (sessionId: string) => {
    setBusySessionId(sessionId);
    setError(null);
    try {
      await apiClient.post(`/privacy/sessions/${sessionId}/revoke`);
      setNotice("Session revoked immediately.");
      await loadPrivacy();
    } catch (err) {
      setError(extractApiError(err, "Could not revoke session.").message);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setBusySessionId("others");
    setError(null);
    try {
      const res = await apiClient.post("/privacy/sessions/revoke-others");
      const count = unwrapData<{ revokedCount: number }>(res.data).revokedCount;
      setNotice(`Revoked ${count} other active session(s).`);
      await loadPrivacy();
    } catch (err) {
      setError(extractApiError(err, "Could not revoke other sessions.").message);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleExportData = async () => {
    setError(null);
    try {
      const res = await apiClient.get("/privacy/export");
      const exported = unwrapData<Record<string, unknown>>(res.data);
      const blob = new Blob([JSON.stringify(exported, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `saralform-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice("Account data export downloaded.");
      await loadPrivacy();
    } catch (err) {
      setError(extractApiError(err, "Failed to export data.").message);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    setError(null);
    try {
      await apiClient.delete("/privacy/account", {
        data: {
          confirmationText: confirmWord,
          password: confirmPassword,
        },
      });
      await logout();
      navigate("/");
    } catch (err) {
      setError(extractApiError(err, "Account deletion failed.").message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Privacy Centre &amp; Controls</h1>
          <p className="text-sm text-slate-500 mt-1">
            Review active permissions, inspect non-sensitive access history, revoke sessions, export your data, or permanently delete your account.
          </p>
        </div>
        <Button variant="outline" onClick={handleExportData}>
          <Download className="w-4 h-4 mr-1.5" /> Export My Data (JSON)
        </Button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {overview && (
        <>
          {/* Permissions & Retention */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  Granted Permissions &amp; Scope
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {overview.permissions.map((perm) => (
                  <div
                    key={perm.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{perm.title}</span>
                      <Badge variant="success">Active</Badge>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{perm.explanation}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Retention &amp; Backup Disclosure
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>
                  <strong>Active Storage Deletion:</strong> {overview.retentionPolicy.activeDeletion}
                </p>
                <p>
                  <strong>Backup Caveat:</strong> {overview.retentionPolicy.backupCaveat}
                </p>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  {overview.retentionPolicy.complianceNotice}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sessions */}
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-primary" />
                    Active &amp; Recent Sessions
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Revoking a session invalidates its Bearer JWT immediately on the next request.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRevokeOthers}
                  isLoading={busySessionId === "others"}
                >
                  Revoke All Other Sessions
                </Button>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {overview.sessions.map((s) => (
                <div
                  key={s.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 uppercase">{s.clientType}</span>
                      {s.isCurrent && <Badge variant="primary">Current Session</Badge>}
                      {s.isActive ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="neutral">Revoked / Expired</Badge>
                      )}
                    </div>
                    <p className="text-slate-500 truncate max-w-xl">{s.userAgent}</p>
                    <p className="text-[11px] text-slate-400">
                      Started {new Date(s.createdAt).toLocaleString()} • Last seen{" "}
                      {new Date(s.lastSeenAt).toLocaleString()}
                    </p>
                  </div>

                  {s.isActive && !s.isCurrent && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => handleRevokeSession(s.id)}
                      isLoading={busySessionId === s.id}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Audit History */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                Recent Access &amp; Activity History
              </CardTitle>
              <CardDescription className="text-xs">
                Safe metadata only — raw personal field values and complete document texts are never stored in audit logs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {overview.auditEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No audit activity recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {overview.auditEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">{ev.eventType}</span>
                        <span className="text-slate-400 ml-2">
                          ({ev.resourceType}
                          {ev.resourceId ? ` • ${ev.resourceId.slice(0, 8)}…` : ""})
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Danger Zone: Account Deletion */}
          <Card className="border-red-200 bg-red-50/30">
            <CardHeader>
              <CardTitle className="text-base text-red-800">Delete Account &amp; All Data</CardTitle>
              <CardDescription className="text-xs text-red-700">
                Permanently deletes your account, General Profile, uploaded files, extracted facts, processing jobs, conflicts, applications, sessions, and audit events from active storage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="danger" size="sm" onClick={() => setDeleteModalOpen(true)}>
                <Trash2 className="w-4 h-4 mr-1.5" /> Delete My Account
              </Button>
            </CardContent>
          </Card>
        </>
      )}

      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm Account Deletion"
        description="This action cannot be undone. All profile values, uploaded documents, extracted candidates, applications, and active storage binaries will be permanently removed."
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <Input
            label='Type "DELETE" to confirm'
            placeholder="DELETE"
            value={confirmWord}
            onChange={(e) => setConfirmWord(e.target.value)}
            required
          />
          <Input
            label="Enter your account password"
            type="password"
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={deleting}
              disabled={confirmWord.trim().toUpperCase() !== "DELETE"}
            >
              Permanently Delete Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
