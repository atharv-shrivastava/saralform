import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Upload,
  Search,
  FileText,
  Trash2,
  Eye,
  RefreshCw,
  Edit3,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  UploadCloud,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import apiClient, { extractApiError, resolveBackendUrl, unwrapData } from "@/lib/api";
import type { DocumentCategory, DocumentStatus, MeSummary, VaultDocument } from "@/types";

const CATEGORIES: Array<{ value: DocumentCategory; label: string }> = [
  { value: "identity", label: "Identity" },
  { value: "address", label: "Address" },
  { value: "income", label: "Income" },
  { value: "education", label: "Education" },
  { value: "bank", label: "Bank" },
  { value: "certificate", label: "Certificate" },
  { value: "other", label: "Other" },
];

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All Statuses" },
  { value: "UPLOADED", label: "Uploaded" },
  { value: "PROCESSING", label: "Processing" },
  { value: "REVIEW_REQUIRED", label: "Review Required" },
  { value: "PARTIALLY_EXTRACTED", label: "Partially Extracted" },
  { value: "COMPLETED", label: "Completed" },
  { value: "FAILED", label: "Failed" },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function statusBadge(status: DocumentStatus) {
  switch (status) {
    case "COMPLETED":
      return <Badge variant="success">Completed</Badge>;
    case "REVIEW_REQUIRED":
      return <Badge variant="warning">Review Required</Badge>;
    case "PARTIALLY_EXTRACTED":
      return <Badge variant="warning">Partially Extracted</Badge>;
    case "PROCESSING":
      return <Badge variant="secondary">Processing</Badge>;
    case "UPLOADED":
      return <Badge variant="neutral">Uploaded</Badge>;
    case "FAILED":
      return <Badge variant="error">Failed</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export function VaultPage() {
  const outlet = useOutletContext<{ summary?: MeSummary | null; refreshSummary?: () => Promise<void> } | undefined>();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>("identity");
  const [uploadTitle, setUploadTitle] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<VaultDocument | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState<DocumentCategory>("other");
  const [deletingDoc, setDeletingDoc] = useState<VaultDocument | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const limits = outlet?.summary?.limits || {
    maxFileSizeMb: 20,
    maxPdfPages: 50,
    allowedFormats: ["PDF", "JPG", "JPEG", "PNG", "WEBP", "DOCX", "XLSX", "TXT"],
  };

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/documents", {
        params: {
          search: search || undefined,
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
        },
      });
      setDocuments(unwrapData<{ documents: VaultDocument[] }>(res.data).documents);
    } catch (err) {
      setError(extractApiError(err, "Could not load documents.").message);
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", uploadCategory);
      if (uploadTitle.trim()) {
        formData.append("title", uploadTitle.trim());
      }

      const res = await apiClient.post("/documents", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const payload = unwrapData<{
        documentId: string;
        duplicateWarning: boolean;
        document: VaultDocument;
      }>(res.data);

      setUploadTitle("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setNotice(
        payload.duplicateWarning
          ? `Uploaded "${payload.document.title}" (checksum matches an existing document — kept separate without silent merging).`
          : `Uploaded "${payload.document.title}" privately and queued processing job.`
      );
      await loadDocuments();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Upload rejected.").message);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenPreview = async (docId: string) => {
    setBusyDocId(docId);
    setError(null);
    try {
      const res = await apiClient.get(`/documents/${docId}`);
      setPreviewDoc(unwrapData<VaultDocument>(res.data));
    } catch (err) {
      setError(extractApiError(err, "Could not load document preview.").message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleReprocess = async (docId: string) => {
    setBusyDocId(docId);
    setError(null);
    try {
      await apiClient.post(`/documents/${docId}/reprocess`);
      setNotice("Reprocessing job queued cleanly.");
      await loadDocuments();
    } catch (err) {
      setError(extractApiError(err, "Could not reprocess document.").message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setBusyDocId(editingDoc.id);
    setError(null);
    try {
      await apiClient.patch(`/documents/${editingDoc.id}`, {
        title: editTitle,
        category: editCategory,
      });
      setEditingDoc(null);
      setNotice("Document metadata updated.");
      await loadDocuments();
    } catch (err) {
      setError(extractApiError(err, "Failed to update document.").message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) return;
    setBusyDocId(deletingDoc.id);
    setError(null);
    try {
      await apiClient.delete(`/documents/${deletingDoc.id}`);
      setDeletingDoc(null);
      setNotice("Document, linked extractions, and active storage object deleted.");
      await loadDocuments();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to delete document.").message);
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Private Document Vault</h1>
        <p className="text-sm text-slate-500 mt-1">
          Files are stored privately per user ID outside public routes and viewed with short-lived signed access. Extraction runs regardless of category.
        </p>
      </div>

      {/* Upload Box */}
      <Card>
        <CardContent className="p-6 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped && !uploading) {
                handleFileUpload(dropped);
              }
            }}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
              isDragging
                ? "border-primary bg-indigo-50/70"
                : "border-slate-200 hover:border-primary/60 hover:bg-slate-50/80"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.txt"
              disabled={uploading}
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
              className="hidden"
            />
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-primary flex items-center justify-center mx-auto mb-2.5">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {uploading
                ? "Uploading & securing document..."
                : "Drag & drop your file here, or click to browse"}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Supports PDF, JPG, JPEG, PNG, WEBP, DOCX, XLSX, TXT
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Document Title (optional)"
              placeholder="e.g. Income Certificate 2026"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Category (optional hint)
              </label>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
            <span>
              Supported: <strong>{limits.allowedFormats.join(", ")}</strong>
            </span>
            <span>
              Enforced limits: <strong>{limits.maxFileSizeMb} MB per file</strong> •{" "}
              <strong>{limits.maxPdfPages} pages per PDF</strong>
            </span>
          </div>
        </CardContent>
      </Card>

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

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <Input
            placeholder="Search by title or filename..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700"
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Document List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <Upload className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">No documents found</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Upload a PDF, image, DOCX, XLSX, or TXT file above. Magic-byte signature checks and size/page limits are enforced automatically.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {documents.map((doc) => (
            <Card key={doc.id}>
              <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-primary flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/vault/${doc.id}`}
                        className="font-bold text-slate-900 hover:text-primary text-sm sm:text-base truncate"
                      >
                        {doc.title}
                      </Link>
                      {statusBadge(doc.status)}
                      <Badge variant="neutral">{doc.category}</Badge>
                      {doc.duplicateWarning && (
                        <Badge variant="warning">
                          <AlertTriangle className="w-3 h-3" /> Duplicate Checksum
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {doc.originalFilename} • {formatBytes(doc.sizeBytes)}
                      {doc.pageCount ? ` • ${doc.pageCount} page(s)` : ""} •{" "}
                      {doc.candidateCount ?? 0} extracted field(s) • Uploaded{" "}
                      {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                    {doc.status === "FAILED" && doc.latestJobErrorMessage && (
                      <p className="text-xs text-red-600">{doc.latestJobErrorMessage}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link to={`/vault/${doc.id}`}>
                    <Button size="sm" variant="primary">
                      Review Fields
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenPreview(doc.id)}
                    isLoading={busyDocId === doc.id}
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingDoc(doc);
                      setEditTitle(doc.title);
                      setEditCategory(doc.category);
                    }}
                  >
                    <Edit3 className="w-3.5 h-3.5 mr-1" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleReprocess(doc.id)}
                    disabled={busyDocId === doc.id}
                    title="Retry processing job"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => setDeletingDoc(doc)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Signed URL Private Preview Modal */}
      <Modal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || "Document Preview"}
        description="Served via short-lived signed access URL (expires automatically)."
        className="max-w-3xl"
      >
        {previewDoc && previewDoc.previewUrl && (
          <div className="space-y-4">
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 min-h-[320px] flex items-center justify-center">
              {previewDoc.mimeType.startsWith("image/") ? (
                <img
                  src={resolveBackendUrl(previewDoc.previewUrl)}
                  alt={previewDoc.title}
                  className="max-h-[480px] object-contain"
                />
              ) : previewDoc.mimeType === "application/pdf" ||
                previewDoc.mimeType === "text/plain" ? (
                <iframe
                  title={previewDoc.title}
                  src={resolveBackendUrl(previewDoc.previewUrl)}
                  className="w-full h-[460px] bg-white"
                />
              ) : (
                <div className="p-8 text-center space-y-2">
                  <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Inline preview not supported for {previewDoc.mimeType}
                  </p>
                  <p className="text-xs text-slate-500">
                    Use the signed download button below to inspect the file safely.
                  </p>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Checksum: <code className="text-[11px]">{previewDoc.checksum.slice(0, 16)}…</code>
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={`${resolveBackendUrl(previewDoc.previewUrl)}&download=true`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button size="sm" variant="outline">
                    <Download className="w-3.5 h-3.5 mr-1.5" /> Download
                  </Button>
                </a>
                <a
                  href={resolveBackendUrl(previewDoc.previewUrl)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button size="sm" variant="secondary">
                    <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> Open Signed Tab
                  </Button>
                </a>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Metadata Modal */}
      <Modal
        isOpen={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        title="Edit Document Metadata"
        description="Rename or recategorise this document without altering the uploaded file."
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            label="Document Title"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            required
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Category</label>
            <select
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value as DocumentCategory)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingDoc(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={busyDocId === editingDoc?.id}>
              Save Metadata
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingDoc)}
        onClose={() => setDeletingDoc(null)}
        title="Delete Document?"
        description="Please review what will be permanently removed before confirming."
      >
        {deletingDoc && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
              <p className="font-semibold">This action will immediately remove:</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li>Private file binary for "{deletingDoc.originalFilename}"</li>
                <li>All extracted candidate fields and extraction jobs linked to this document</li>
                <li>A safe, non-sensitive audit log event will record the deletion</li>
              </ul>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeletingDoc(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                isLoading={busyDocId === deletingDoc.id}
              >
                Delete Permanently
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
