import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import {
  FileText,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  Plus,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  Lock,
  Sparkles,
} from "lucide-react";
import { CANONICAL_FIELDS } from "@contracts/index";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import apiClient, { extractApiError, resolveBackendUrl, unwrapData } from "@/lib/api";
import type {
  CanonicalFieldKey,
  DataScope,
  DocumentExtractionPayload,
  ExtractedCandidateField,
  VaultDocument,
} from "@/types";

function confidenceText(conf: number) {
  if (conf >= 0.9) return "High confidence extraction — verify against source";
  if (conf >= 0.7) return "Medium confidence — review carefully";
  return "Low confidence — check document preview";
}

export function DocumentReviewPage() {
  const { documentId } = useParams<{ documentId?: string }>();
  const navigate = useNavigate();
  const outlet = useOutletContext<{ refreshSummary?: () => Promise<void> } | undefined>();

  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string>(documentId || "");
  const [payload, setPayload] = useState<DocumentExtractionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyFieldId, setBusyFieldId] = useState<string | null>(null);
  const [reprocessing, setReprocessing] = useState(false);

  const [edits, setEdits] = useState<Record<string, { value: string; canonicalKey: string }>>({});
  const [promoteConfirmField, setPromoteConfirmField] = useState<ExtractedCandidateField | null>(null);

  // Manual field entry fallback (for EXTRACTION_NO_TEXT / stubbed W2)
  const [manualLabel, setManualLabel] = useState("");
  const [manualValue, setManualValue] = useState("");
  const [manualKey, setManualKey] = useState<string>("certificate_number");
  const [manualScope, setManualScope] = useState<DataScope>("DOCUMENT_SPECIFIC");
  const [addingManual, setAddingManual] = useState(false);

  const loadListAndDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const listRes = await apiClient.get("/documents");
      const allDocs = unwrapData<{ documents: VaultDocument[] }>(listRes.data).documents;
      setDocs(allDocs);

      const targetId =
        documentId ||
        selectedId ||
        allDocs.find((d) => d.status === "REVIEW_REQUIRED")?.id ||
        allDocs[0]?.id ||
        "";

      if (targetId) {
        setSelectedId(targetId);
        const extRes = await apiClient.get(`/documents/${targetId}/extraction`);
        const extData = unwrapData<DocumentExtractionPayload>(extRes.data);
        setPayload(extData);

        const initialEdits: Record<string, { value: string; canonicalKey: string }> = {};
        for (const f of extData.fields) {
          initialEdits[f.id] = {
            value: f.normalizedValue ?? f.rawValue ?? "",
            canonicalKey: f.canonicalKey || "",
          };
        }
        setEdits(initialEdits);
      } else {
        setPayload(null);
      }
    } catch (err) {
      setError(extractApiError(err, "Could not load document extraction details.").message);
    } finally {
      setLoading(false);
    }
  }, [documentId, selectedId]);

  useEffect(() => {
    if (documentId) setSelectedId(documentId);
  }, [documentId]);

  useEffect(() => {
    loadListAndDetail();
  }, [loadListAndDetail]);

  const handleReviewAction = async (
    field: ExtractedCandidateField,
    reviewStatus: "APPROVED" | "REJECTED" | "DOCUMENT_ONLY" | "EDITED",
    promoteToProfile: boolean
  ) => {
    if (!payload) return;
    setBusyFieldId(field.id);
    setError(null);
    setNotice(null);
    try {
      const edit = edits[field.id];
      const res = await apiClient.patch(
        `/documents/${payload.document.id}/extraction/review`,
        {
          items: [
            {
              fieldId: field.id,
              reviewStatus,
              correctedValue: edit?.value ?? field.normalizedValue ?? field.rawValue,
              canonicalKey: (edit?.canonicalKey || field.canonicalKey || null) as CanonicalFieldKey | null,
              scope: promoteToProfile ? "GENERAL_PROFILE" : "DOCUMENT_SPECIFIC",
              promoteToProfile,
            },
          ],
        }
      );
      const updated = unwrapData<DocumentExtractionPayload>(res.data);
      setPayload(updated);
      setPromoteConfirmField(null);

      if (updated.conflictsCreated && updated.conflictsCreated.length > 0) {
        setNotice(
          `Conflict detected for "${updated.conflictsCreated[0].canonicalKey}"! Your verified General Profile was NOT overwritten — resolve it in Conflicts.`
        );
      } else if (promoteToProfile) {
        setNotice("Value approved and promoted into your General Profile with source provenance.");
      } else {
        setNotice(`Updated review state to ${reviewStatus.replace(/_/g, " ")}.`);
      }
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Could not save review decision.").message);
    } finally {
      setBusyFieldId(null);
    }
  };

  const handleRunOcr = async () => {
    if (!payload) return;
    setReprocessing(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.post(`/documents/${payload.document.id}/process`);
      await loadListAndDetail();
      setNotice("OCR & structured extraction completed. Review extracted candidates below.");
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to re-run OCR extraction.").message);
    } finally {
      setReprocessing(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payload || !manualLabel.trim() || !manualValue.trim()) return;
    setAddingManual(true);
    setError(null);
    try {
      await apiClient.post(`/documents/${payload.document.id}/extraction/candidates`, {
        rawLabel: manualLabel.trim(),
        value: manualValue.trim(),
        canonicalKey: manualKey || null,
        scope: manualScope,
        page: 1,
      });
      setManualLabel("");
      setManualValue("");
      setNotice("Manual field added to this document's review queue.");
      await loadListAndDetail();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Could not add manual field.").message);
    } finally {
      setAddingManual(false);
    }
  };

  if (loading) {
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  }

  if (docs.length === 0) {
    return (
      <Card>
        <CardContent className="p-10 text-center space-y-3">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">No documents to review</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Upload a document to your private vault first to inspect extraction candidates and verify values.
          </p>
          <Link to="/vault" className="inline-block">
            <Button size="sm">Go to Document Vault</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Document Review Queue</h1>
          <p className="text-sm text-slate-500 mt-1">
            Compare extracted candidates against the source preview. Extracted values are never treated as verified or reusable until you explicitly confirm them.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              navigate(`/vault/${e.target.value}`);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 max-w-xs"
          >
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({d.status})
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={handleRunOcr} isLoading={reprocessing} disabled={!payload}>
            <Sparkles className="w-4 h-4 mr-1.5" /> Run OCR
          </Button>
          <Button variant="outline" size="sm" onClick={loadListAndDetail}>
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            {notice}
          </span>
          {payload && payload.openConflictsCount > 0 && (
            <Link to="/conflicts" className="font-semibold underline text-amber-800">
              Open Conflicts
            </Link>
          )}
        </div>
      )}

      {payload && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Signed Private Source Preview */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">{payload.document.title}</CardTitle>
              <CardDescription className="text-xs">
                {payload.document.originalFilename} • Status: {payload.document.status}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 min-h-[340px] flex items-center justify-center">
                {payload.document.previewUrl ? (
                  payload.document.mimeType.startsWith("image/") ? (
                    <img
                      src={resolveBackendUrl(payload.document.previewUrl)}
                      alt={payload.document.title}
                      className="max-h-[460px] object-contain"
                    />
                  ) : payload.document.mimeType === "application/pdf" ||
                    payload.document.mimeType === "text/plain" ? (
                    <iframe
                      title={payload.document.title}
                      src={resolveBackendUrl(payload.document.previewUrl)}
                      className="w-full h-[460px] bg-white"
                    />
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Preview unavailable for {payload.document.mimeType}. Download from Vault to inspect.
                    </div>
                  )
                ) : null}
              </div>

              {payload.extraction && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      <strong>Extraction engine:</strong> {payload.extraction.provider}
                      {payload.extraction.language ? ` • Lang: ${payload.extraction.language}` : ""}
                    </p>
                    {payload.extraction.quality && (
                      <Badge
                        variant={
                          payload.extraction.quality.qualityScore >= 0.85
                            ? "success"
                            : payload.extraction.quality.qualityScore >= 0.65
                            ? "warning"
                            : "error"
                        }
                      >
                        Quality: {Math.round(payload.extraction.quality.qualityScore * 100)}%
                      </Badge>
                    )}
                  </div>
                  {payload.extraction.quality?.isBlurry && (
                    <p className="text-amber-700 font-medium">
                      Quality Check: Scan appears blurry — double-check all extracted values before approving.
                    </p>
                  )}
                  {payload.extraction.errorMessage && (
                    <p className="text-amber-700">{payload.extraction.errorMessage}</p>
                  )}
                  {payload.extraction.textPreview && (
                    <details className="pt-1">
                      <summary className="cursor-pointer font-semibold text-slate-700 hover:text-primary">
                        View cleaned OCR text preview
                      </summary>
                      <pre className="mt-2 p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] whitespace-pre-wrap max-h-40 overflow-auto font-mono text-slate-700">
                        {payload.extraction.textPreview}
                      </pre>
                    </details>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right: Candidates + Manual Entry */}
          <div className="lg:col-span-7 space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Extracted &amp; Document Fields</CardTitle>
                <CardDescription className="text-xs">
                  Distinguish between Document-Specific facts (stored here only) and General Profile promotion (reused on future forms).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {payload.fields.length === 0 ? (
                  <div className="p-5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      No extracted fields yet ({payload.extraction?.errorCode || "PENDING"})
                    </div>
                    <p className="text-amber-800">
                      Workstream 1 preserves documents safely and mounts the Workstream 2 extraction contract. While Workstream 2 OCR/AI is stubbed or when a scan yields no text, you can add verified fields manually below.
                    </p>
                  </div>
                ) : (
                  payload.fields.map((field) => {
                    const edit = edits[field.id] || {
                      value: field.normalizedValue ?? field.rawValue ?? "",
                      canonicalKey: field.canonicalKey || "",
                    };

                    return (
                      <div
                        key={field.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{field.rawLabel}</p>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`font-semibold ${
                                  field.confidence >= 0.9
                                    ? "text-emerald-700"
                                    : field.confidence >= 0.7
                                    ? "text-amber-700"
                                    : "text-red-700"
                                }`}
                              >
                                {Math.round(field.confidence * 100)}% confidence
                              </span>
                              <span>•</span>
                              <span>{confidenceText(field.confidence)}</span>
                              {field.evidence?.page ? ` • Page ${field.evidence.page}` : ""}
                              {field.evidence?.sheet ? ` • Sheet ${field.evidence.sheet}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant={
                                field.reviewStatus === "APPROVED" ||
                                field.reviewStatus === "EDITED"
                                  ? "success"
                                  : field.reviewStatus === "REJECTED"
                                  ? "error"
                                  : "warning"
                              }
                            >
                              {field.reviewStatus.replace(/_/g, " ")}
                            </Badge>
                            <Badge variant="neutral">
                              {field.scope === "GENERAL_PROFILE"
                                ? "Promoted to Profile"
                                : "Document-Specific"}
                            </Badge>
                          </div>
                        </div>

                        {field.evidence?.snippet && (
                          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-600 font-mono">
                            Evidence: "{field.evidence.snippet}"
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Input
                            label="Reviewed Value"
                            value={edit.value}
                            onChange={(e) =>
                              setEdits((prev) => ({
                                ...prev,
                                [field.id]: { ...edit, value: e.target.value },
                              }))
                            }
                          />
                          <div className="space-y-1.5">
                            <label className="block text-sm font-medium text-slate-700">
                              Canonical Key Mapping
                            </label>
                            <select
                              value={edit.canonicalKey}
                              onChange={(e) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [field.id]: { ...edit, canonicalKey: e.target.value },
                                }))
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"
                            >
                              <option value="">Custom / Unmapped (Document Only)</option>
                              {CANONICAL_FIELDS.map((cf) => (
                                <option key={cf.key} value={cf.key}>
                                  {cf.label} ({cf.key})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            isLoading={busyFieldId === field.id}
                            onClick={() => handleReviewAction(field, "DOCUMENT_ONLY", false)}
                          >
                            <Lock className="w-3.5 h-3.5 mr-1" /> Keep Document-Only
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            isLoading={busyFieldId === field.id}
                            onClick={() => handleReviewAction(field, "EDITED", false)}
                          >
                            Save Correction
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!edit.canonicalKey || busyFieldId === field.id}
                            onClick={() => setPromoteConfirmField(field)}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5 mr-1" /> Promote to General Profile
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50"
                            isLoading={busyFieldId === field.id}
                            onClick={() => handleReviewAction(field, "REJECTED", false)}
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Manual Candidate Entry */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Plus className="w-4 h-4 text-primary" />
                  Add Field Manually from Document Preview
                </CardTitle>
                <CardDescription className="text-xs">
                  Useful when OCR returns no text or you want to record a verified certificate detail directly.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleManualAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Label on Document"
                    placeholder="e.g. Certificate No."
                    value={manualLabel}
                    onChange={(e) => setManualLabel(e.target.value)}
                    required
                  />
                  <Input
                    label="Value"
                    placeholder="e.g. INC/2026/00123"
                    value={manualValue}
                    onChange={(e) => setManualValue(e.target.value)}
                    required
                  />
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">
                      Canonical Field Key
                    </label>
                    <select
                      value={manualKey}
                      onChange={(e) => setManualKey(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"
                    >
                      <option value="">Custom Field (Unmapped)</option>
                      {CANONICAL_FIELDS.map((cf) => (
                        <option key={cf.key} value={cf.key}>
                          {cf.label} ({cf.key})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">
                      Storage Scope
                    </label>
                    <select
                      value={manualScope}
                      onChange={(e) => setManualScope(e.target.value as DataScope)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"
                    >
                      <option value="DOCUMENT_SPECIFIC">Document-Specific (Default)</option>
                      <option value="GENERAL_PROFILE">Candidate for General Profile</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" size="sm" isLoading={addingManual}>
                      <Plus className="w-4 h-4 mr-1.5" /> Add Field to Review Queue
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Deliberate Promote to General Profile Confirmation Modal */}
      <Modal
        isOpen={Boolean(promoteConfirmField)}
        onClose={() => setPromoteConfirmField(null)}
        title="Promote Value to General Profile?"
        description="Please review the effect of promoting this document value."
      >
        {promoteConfirmField && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-primary" /> What happens when you promote:
              </p>
              <ul className="list-disc list-inside space-y-1">
                <li>
                  The value{" "}
                  <strong>
                    "{edits[promoteConfirmField.id]?.value ?? promoteConfirmField.normalizedValue}"
                  </strong>{" "}
                  will be saved under{" "}
                  <code>{edits[promoteConfirmField.id]?.canonicalKey}</code> in your General Profile as{" "}
                  <strong>DOCUMENT_VERIFIED</strong>.
                </li>
                <li>
                  The browser extension can reuse General Profile values on future supported forms.
                </li>
                <li>
                  If your General Profile already holds a different verified value, FormSaathi will{" "}
                  <strong>flag a conflict</strong> instead of silently overwriting it.
                </li>
              </ul>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPromoteConfirmField(null)}>
                Cancel
              </Button>
              <Button
                isLoading={busyFieldId === promoteConfirmField.id}
                onClick={() => handleReviewAction(promoteConfirmField, "APPROVED", true)}
              >
                Confirm &amp; Promote
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
