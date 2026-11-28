import React, { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Plus,
  FileSpreadsheet,
  ExternalLink,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Link2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import apiClient, { extractApiError, unwrapData } from "@/lib/api";
import type {
  ApplicationRecordItem,
  ApplicationStatus,
  ApplicationTemplate,
  DocumentCategory,
  RequirementStatus,
  VaultDocument,
} from "@/types";

const APP_STATUSES: ApplicationStatus[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "WAITING_FOR_DOCUMENT",
  "READY_FOR_REVIEW",
  "SUBMITTED",
  "COMPLETED",
  "ABANDONED",
];

function reqBadge(status: RequirementStatus) {
  switch (status) {
    case "AVAILABLE":
      return <Badge variant="success">Available</Badge>;
    case "MISSING":
      return <Badge variant="error">Missing</Badge>;
    case "NEEDS_UPDATE":
      return <Badge variant="warning">Needs Update / Failed</Badge>;
    case "NEEDS_REVIEW":
      return <Badge variant="warning">Needs Review / Confirmation</Badge>;
  }
}

export function ApplicationsPage() {
  const outlet = useOutletContext<{ refreshSummary?: () => Promise<void> } | undefined>();
  const [applications, setApplications] = useState<ApplicationRecordItem[]>([]);
  const [templates, setTemplates] = useState<ApplicationTemplate[]>([]);
  const [vaultDocs, setVaultDocs] = useState<VaultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPortalUrl, setNewPortalUrl] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newTemplate, setNewTemplate] = useState("scholarship_basic");
  const [creating, setCreating] = useState(false);

  const [linkModal, setLinkModal] = useState<{ appId: string; reqId: string; label: string } | null>(null);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [userConfirmed, setUserConfirmed] = useState(true);

  const [addReqAppId, setAddReqAppId] = useState<string | null>(null);
  const [reqLabel, setReqLabel] = useState("");
  const [reqCat, setReqCat] = useState<DocumentCategory>("other");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appsRes, tplRes, docsRes] = await Promise.all([
        apiClient.get("/applications"),
        apiClient.get("/applications/templates"),
        apiClient.get("/documents"),
      ]);
      setApplications(
        unwrapData<{ applications: ApplicationRecordItem[] }>(appsRes.data).applications
      );
      setTemplates(unwrapData<{ templates: ApplicationTemplate[] }>(tplRes.data).templates);
      const docs = unwrapData<{ documents: VaultDocument[] }>(docsRes.data).documents;
      setVaultDocs(docs);
      if (docs[0]) setSelectedDocId(docs[0].id);
    } catch (err) {
      setError(extractApiError(err, "Unable to load applications.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiClient.post("/applications", {
        name: newName.trim(),
        portalUrl: newPortalUrl.trim() || null,
        dueDate: newDueDate || null,
        notes: newNotes.trim() || null,
        status: "NOT_STARTED",
        templateKey: newTemplate || null,
      });
      setCreateOpen(false);
      setNewName("");
      setNewPortalUrl("");
      setNewDueDate("");
      setNewNotes("");
      setNotice("Application tracker created. Status is user-managed.");
      await loadAll();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to create application.").message);
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (appId: string, nextStatus: ApplicationStatus) => {
    setError(null);
    try {
      await apiClient.patch(`/applications/${appId}`, { status: nextStatus });
      setNotice(`Application status updated to ${nextStatus.replace(/_/g, " ")}.`);
      await loadAll();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to update application status.").message);
    }
  };

  const handleDeleteApp = async (appId: string) => {
    setError(null);
    try {
      await apiClient.delete(`/applications/${appId}`);
      setNotice("Application record deleted.");
      await loadAll();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to delete application.").message);
    }
  };

  const handleLinkDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkModal || !selectedDocId) return;
    setError(null);
    try {
      await apiClient.post(`/applications/${linkModal.appId}/documents`, {
        requirementId: linkModal.reqId,
        documentId: selectedDocId,
        userConfirmed,
      });
      setLinkModal(null);
      setNotice("Vault document linked to checklist item.");
      await loadAll();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Could not link document.").message);
    }
  };

  const handleAddCustomRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addReqAppId || !reqLabel.trim()) return;
    setError(null);
    try {
      await apiClient.post(`/applications/${addReqAppId}/requirements`, {
        requirementKey: reqLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 60) || "custom_doc",
        label: reqLabel.trim(),
        expectedCategory: reqCat,
        required: true,
      });
      setAddReqAppId(null);
      setReqLabel("");
      setNotice("Checklist item added.");
      await loadAll();
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Could not add requirement.").message);
    }
  };

  if (loading) {
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Application Tracker &amp; Missing Document Check
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track user-managed application progress and compare required checklists against your private document vault.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" /> New Application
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

      {applications.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">No applications yet</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create an application record with a curated checklist template or your own custom list to verify document readiness.
            </p>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              Create First Application
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {applications.map((app) => (
            <Card key={app.id}>
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <CardTitle className="text-lg">{app.name}</CardTitle>
                      <Badge variant={app.status === "SUBMITTED" || app.status === "COMPLETED" ? "success" : "primary"}>
                        {app.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs flex flex-wrap items-center gap-3 mt-1">
                      <span>Started: {app.startedDate}</span>
                      {app.dueDate && <span>Due: {app.dueDate}</span>}
                      {app.portalUrl && (
                        <a
                          href={app.portalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1"
                        >
                          Portal Link <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={app.status}
                      onChange={(e) =>
                        handleStatusChange(app.id, e.target.value as ApplicationStatus)
                      }
                      aria-label="Application status"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {APP_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => handleDeleteApp(app.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {app.notes && (
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {app.notes}
                  </p>
                )}

                <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-[11px] text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{app.templateDisclaimer}</span>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Document Checklist ({app.checklistSummary.available}/{app.checklistSummary.total} available)
                    </h4>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAddReqAppId(app.id)}
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add Item
                    </Button>
                  </div>

                  {app.requirements.length === 0 ? (
                    <p className="text-xs text-slate-500">No checklist items yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {app.requirements.map((req) => (
                        <div
                          key={req.id}
                          className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-800">
                                {req.label}
                              </span>
                              {reqBadge(req.status)}
                              <Badge variant="neutral">{req.expectedCategory}</Badge>
                            </div>
                            <p className="text-xs text-slate-500">
                              {req.linkedDocumentTitle
                                ? `Matched vault document: "${req.linkedDocumentTitle}" (${
                                    req.userConfirmed ? "User confirmed" : "Unconfirmed"
                                  })`
                                : "No matching document linked or uploaded in this category."}
                            </p>
                          </div>

                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={vaultDocs.length === 0}
                            onClick={() =>
                              setLinkModal({
                                appId: app.id,
                                reqId: req.id,
                                label: req.label,
                              })
                            }
                          >
                            <Link2 className="w-3.5 h-3.5 mr-1" /> Link Vault Doc
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Application Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Application Tracker"
        description="Status is managed by you (FormSaathi never scrapes portals or submits automatically)."
      >
        <form onSubmit={handleCreateApp} className="space-y-4">
          <Input
            label="Service / Scheme Name"
            placeholder="e.g. State Merit Scholarship 2026"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <Input
            label="Portal URL (optional)"
            placeholder="https://scholarships.gov.in"
            value={newPortalUrl}
            onChange={(e) => setNewPortalUrl(e.target.value)}
          />
          <Input
            label="Due Date (optional)"
            type="date"
            value={newDueDate}
            onChange={(e) => setNewDueDate(e.target.value)}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Requirements Checklist Template
            </label>
            <select
              value={newTemplate}
              onChange={(e) => setNewTemplate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              {templates.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.name}
                </option>
              ))}
              <option value="">Blank Custom Checklist</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Notes (optional)</label>
            <textarea
              rows={2}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900"
              placeholder="Any personal reminders..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={creating}>
              Create Tracker
            </Button>
          </div>
        </form>
      </Modal>

      {/* Link Vault Document Modal */}
      <Modal
        isOpen={Boolean(linkModal)}
        onClose={() => setLinkModal(null)}
        title="Link Vault Document"
        description={linkModal?.label}
      >
        <form onSubmit={handleLinkDocument} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Choose Document from Your Private Vault
            </label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              {vaultDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.category} • {d.status})
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={userConfirmed}
              onChange={(e) => setUserConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I confirm this document matches the official portal requirement for this application.
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLinkModal(null)}>
              Cancel
            </Button>
            <Button type="submit">Link Document</Button>
          </div>
        </form>
      </Modal>

      {/* Add Custom Requirement Modal */}
      <Modal
        isOpen={Boolean(addReqAppId)}
        onClose={() => setAddReqAppId(null)}
        title="Add Checklist Requirement"
      >
        <form onSubmit={handleAddCustomRequirement} className="space-y-4">
          <Input
            label="Required Document Label"
            placeholder="e.g. Domicile Certificate"
            value={reqLabel}
            onChange={(e) => setReqLabel(e.target.value)}
            required
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Expected Vault Category
            </label>
            <select
              value={reqCat}
              onChange={(e) => setReqCat(e.target.value as DocumentCategory)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              <option value="identity">Identity</option>
              <option value="address">Address</option>
              <option value="income">Income</option>
              <option value="education">Education</option>
              <option value="bank">Bank</option>
              <option value="certificate">Certificate</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddReqAppId(null)}>
              Cancel
            </Button>
            <Button type="submit">Add Requirement</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
