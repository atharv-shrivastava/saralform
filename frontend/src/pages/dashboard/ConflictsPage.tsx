import React, { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  GitCompareArrows,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import apiClient, { extractApiError, unwrapData } from "@/lib/api";
import type { ConflictItem, ConflictResolutionAction } from "@/types";

export function ConflictsPage() {
  const outlet = useOutletContext<{ refreshSummary?: () => Promise<void> } | undefined>();
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadConflicts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/profile/conflicts");
      setConflicts(unwrapData<{ conflicts: ConflictItem[] }>(res.data).conflicts);
    } catch (err) {
      setError(extractApiError(err, "Unable to load conflicts.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConflicts();
  }, [loadConflicts]);

  const handleResolve = async (conflictId: string, action: ConflictResolutionAction) => {
    setBusyId(conflictId);
    setError(null);
    setNotice(null);
    try {
      await apiClient.post(`/profile/conflicts/${conflictId}/resolve`, { action });
      setNotice(`Conflict resolved with action: ${action.replace(/_/g, " ")}.`);
      await loadConflicts();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Could not resolve conflict.").message);
    } finally {
      setBusyId(null);
    }
  };

  const openConflicts = conflicts.filter((c) => c.status === "OPEN");
  const resolvedConflicts = conflicts.filter((c) => c.status === "RESOLVED");

  if (loading) {
    return <Skeleton className="h-72 w-full rounded-2xl" />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Value Conflicts &amp; Resolution</h1>
        <p className="text-sm text-slate-500 mt-1">
          When two sources propose different values for the same canonical field, FormSaathi pauses automatic updates and preserves both sources until you choose.
        </p>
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

      {openConflicts.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">No open conflicts</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              All verified General Profile values are consistent across your reviewed documents.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Open Conflicts ({openConflicts.length})
          </h2>

          {openConflicts.map((c) => (
            <Card key={c.id} className="border-amber-200">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      {c.fieldLabel}{" "}
                      <span className="font-mono text-xs text-slate-400">
                        ({c.canonicalKey})
                      </span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Detected {new Date(c.createdAt).toLocaleString()}
                    </CardDescription>
                  </div>
                  <Badge variant="warning">Action Required</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-slate-500">
                        Current Profile Value
                      </span>
                      <Badge variant="primary">
                        {c.currentVerificationStatus || "VERIFIED"}
                      </Badge>
                    </div>
                    <p className="text-base font-bold text-slate-900">
                      {c.currentValue || "—"}
                    </p>
                    <p className="text-xs text-slate-500">{c.currentSourceLabel}</p>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-amber-700">
                        Incoming Document Value
                      </span>
                      <Badge variant="warning">Pending Decision</Badge>
                    </div>
                    <p className="text-base font-bold text-slate-900">
                      {c.incomingValue || "—"}
                    </p>
                    <p className="text-xs text-slate-600">
                      {c.incomingSourceLabel}
                      {c.incomingExtractedAt
                        ? ` • Extracted ${new Date(c.incomingExtractedAt).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={busyId === c.id}
                    onClick={() => handleResolve(c.id, "KEEP_CURRENT")}
                  >
                    Keep current profile value
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    isLoading={busyId === c.id}
                    onClick={() => handleResolve(c.id, "REPLACE_WITH_NEW")}
                  >
                    Replace with this value
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={busyId === c.id}
                    onClick={() => handleResolve(c.id, "KEEP_DOCUMENT_SPECIFIC")}
                  >
                    Keep as document-specific
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-amber-800 hover:bg-amber-50"
                    isLoading={busyId === c.id}
                    onClick={() => handleResolve(c.id, "MARK_BOTH_REVIEW")}
                  >
                    Mark both as requiring review
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Resolved Conflict History */}
      {resolvedConflicts.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400" />
            Resolved History ({resolvedConflicts.length})
          </h2>
          <div className="space-y-2.5">
            {resolvedConflicts.map((c) => (
              <Card key={c.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-800">
                      {c.fieldLabel} ({c.canonicalKey})
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      "{c.currentValue}" vs "{c.incomingValue}"
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="success">
                      {c.resolutionAction?.replace(/_/g, " ") || "RESOLVED"}
                    </Badge>
                    {c.resolvedAt && (
                      <span className="text-slate-400">
                        {new Date(c.resolvedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
