import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  CheckCircle2,
  AlertTriangle,
  Save,
  Sparkles,
  FileText,
  Edit3,
  AlertCircle,
  Lock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import apiClient, { extractApiError, unwrapData } from "@/lib/api";
import type {
  CanonicalFieldCatalogItem,
  CanonicalFieldKey,
  DerivedSuggestion,
  ProfileFieldItem,
  ProfilePayload,
  VerificationStatus,
} from "@/types";

const GROUP_ORDER = [
  "Identity",
  "Contact",
  "Address",
  "Family / relationship",
  "Education",
  "Financial / scheme",
] as const;

function verificationBadge(status: VerificationStatus | undefined) {
  switch (status) {
    case "USER_VERIFIED":
      return <Badge variant="success">User Verified</Badge>;
    case "DOCUMENT_VERIFIED":
      return <Badge variant="primary">Document Verified</Badge>;
    case "NEEDS_REVIEW":
      return <Badge variant="warning">Needs Review</Badge>;
    default:
      return <Badge variant="neutral">Unverified</Badge>;
  }
}

export function ProfilePage() {
  const outlet = useOutletContext<{ refreshSummary?: () => Promise<void> } | undefined>();
  const [profile, setProfile] = useState<ProfilePayload | null>(null);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/profile");
      const data = unwrapData<ProfilePayload>(res.data);
      setProfile(data);
      setLanguage(data.generalProfile.preferredLanguage || "en");

      const initialDrafts: Record<string, string> = {};
      for (const field of data.fields) {
        initialDrafts[field.canonicalKey] =
          field.value !== null && field.value !== undefined ? String(field.value) : "";
      }
      setDraftValues(initialDrafts);
      setDirtyKeys(new Set());
    } catch (err) {
      setError(extractApiError(err, "Could not load General Profile.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const fieldMap = useMemo(() => {
    const map: Record<string, ProfileFieldItem> = {};
    for (const f of profile?.fields || []) {
      map[f.canonicalKey] = f;
    }
    return map;
  }, [profile]);

  const groupedCatalog = useMemo(() => {
    const groups: Record<string, CanonicalFieldCatalogItem[]> = {};
    for (const def of profile?.canonicalCatalog || []) {
      if (def.defaultScope !== "GENERAL_PROFILE") continue;
      if (!groups[def.group]) groups[def.group] = [];
      groups[def.group].push(def);
    }
    return groups;
  }, [profile]);

  const handleFieldChange = (key: string, value: string) => {
    setDraftValues((prev) => ({ ...prev, [key]: value }));
    setDirtyKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setSuccessMsg(null);
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const keysToSave = Array.from(dirtyKeys);
    if (keysToSave.length === 0 && language === profile.generalProfile.preferredLanguage) {
      setSuccessMsg("No unsaved profile changes.");
      return;
    }

    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const fieldsPayload =
        keysToSave.length > 0
          ? keysToSave.map((key) => ({
              canonicalKey: key as CanonicalFieldKey,
              value: draftValues[key]?.trim() || null,
              verificationStatus: "USER_VERIFIED" as const,
            }))
          : [
              {
                canonicalKey: "full_name" as CanonicalFieldKey,
                value: draftValues["full_name"]?.trim() || profile.generalProfile.fullName || null,
                verificationStatus: "USER_VERIFIED" as const,
              },
            ];

      const res = await apiClient.patch("/profile", {
        fields: fieldsPayload,
        preferredLanguage: language,
      });
      const updated = unwrapData<ProfilePayload>(res.data);
      setProfile(updated);
      setDirtyKeys(new Set());
      setSuccessMsg("General Profile saved with USER_VERIFIED provenance.");
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to save profile changes.").message);
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptSuggestion = async (suggestion: DerivedSuggestion) => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiClient.patch("/profile", {
        fields: [
          {
            canonicalKey: suggestion.canonicalKey,
            value: suggestion.suggestedValue,
            verificationStatus: "USER_VERIFIED",
          },
        ],
      });
      const updated = unwrapData<ProfilePayload>(res.data);
      setProfile(updated);
      setDraftValues((prev) => ({
        ...prev,
        [suggestion.canonicalKey]: suggestion.suggestedValue,
      }));
      setSuccessMsg(`Confirmed "${suggestion.canonicalKey}" into your General Profile.`);
      if (outlet?.refreshSummary) await outlet.refreshSummary();
    } catch (err) {
      setError(extractApiError(err, "Failed to confirm suggestion.").message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">General Profile</h1>
          <p className="text-sm text-slate-500 mt-1">
            Reusable personal details approved for supported form filling. Document-only facts remain stored separately against each certificate.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as "en" | "hi")}
            aria-label="Preferred language"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="en">Language: English</option>
            <option value="hi">Language: Hindi / Bilingual</option>
          </select>
          <Button
            onClick={handleSaveAll}
            isLoading={saving}
            disabled={dirtyKeys.size === 0 && language === profile?.generalProfile.preferredLanguage}
          >
            <Save className="w-4 h-4 mr-1.5" /> Save Changes
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {profile && profile.openConflictsCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-amber-800 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              You have {profile.openConflictsCount} unresolved value conflict(s) between documents and your profile.
            </span>
          </div>
          <Link to="/conflicts">
            <Button size="sm" variant="outline" className="border-amber-300 text-amber-900">
              Review Conflicts
            </Button>
          </Link>
        </div>
      )}

      {/* Derived suggestions (e.g. first_name / last_name inferred from full_name) */}
      {profile && profile.derivedSuggestions.length > 0 && (
        <Card className="border-indigo-200 bg-indigo-50/40">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2 text-primary font-semibold text-sm">
              <Sparkles className="w-4 h-4" />
              Derived Suggestions (Require Confirmation)
            </div>
            <CardDescription className="text-xs">
              Name splitting can be ambiguous. Confirm only if accurate; your original Full Name stays preserved separately.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {profile.derivedSuggestions.map((s) => (
              <div
                key={s.canonicalKey}
                className="bg-white p-3.5 rounded-xl border border-indigo-100 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">
                    {s.canonicalKey.replace(/_/g, " ")}
                  </p>
                  <p className="text-sm font-bold text-slate-900">{s.suggestedValue}</p>
                  <p className="text-[11px] text-slate-400">From {s.derivedFrom}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleAcceptSuggestion(s)}
                  disabled={saving}
                >
                  Confirm &amp; Save
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Canonical General Profile Form Groups */}
      <form onSubmit={handleSaveAll} className="space-y-6">
        {GROUP_ORDER.map((groupName) => {
          const defs = groupedCatalog[groupName] || [];
          if (defs.length === 0) return null;

          return (
            <Card key={groupName}>
              <CardHeader>
                <CardTitle className="text-base">{groupName}</CardTitle>
                <CardDescription className="text-xs">
                  Canonical keys preserved across portals ({defs.length} fields)
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {defs.map((def) => {
                  const saved = fieldMap[def.key];
                  const val = draftValues[def.key] ?? "";
                  const isDirty = dirtyKeys.has(def.key);

                  return (
                    <div key={def.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`field-${def.key}`}
                          className="text-xs font-semibold text-slate-700"
                        >
                          {def.label}{" "}
                          <span className="font-mono text-[10px] text-slate-400">
                            ({def.key})
                          </span>
                        </label>
                        {isDirty ? (
                          <Badge variant="warning">Unsaved edit</Badge>
                        ) : (
                          verificationBadge(saved?.verificationStatus)
                        )}
                      </div>
                      <Input
                        id={`field-${def.key}`}
                        type={def.valueType === "date" ? "date" : "text"}
                        value={val}
                        onChange={(e) => handleFieldChange(def.key, e.target.value)}
                        placeholder={`Enter ${def.label.toLowerCase()}`}
                      />
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          {saved
                            ? saved.sourceLabel
                            : "Not yet stored — only verified values are autofilled"}
                        </span>
                        {saved?.updatedAt && (
                          <span>{new Date(saved.updatedAt).toLocaleDateString()}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          );
        })}

        <div className="flex justify-end">
          <Button type="submit" isLoading={saving}>
            <Save className="w-4 h-4 mr-2" /> Save General Profile
          </Button>
        </div>
      </form>

      {/* Separate Document-Specific Scope Section */}
      <Card className="border-slate-200 bg-slate-50/70">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-500" />
                Document-Specific Data (Separate Scope)
              </CardTitle>
              <CardDescription className="text-xs">
                Certificate numbers, roll numbers, issue/expiry dates, and issuing authorities belong strictly to their source document and are excluded from general autofill unless explicitly promoted.
              </CardDescription>
            </div>
            <Link to="/review">
              <Button size="sm" variant="outline">
                <Edit3 className="w-3.5 h-3.5 mr-1.5" /> Review Documents
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {!profile || profile.documentSpecificFacts.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No approved document-specific facts yet. Review uploaded documents to approve certificate numbers or document references.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {profile.documentSpecificFacts.map((item) => (
                <Link
                  key={item.id}
                  to={`/vault/${item.documentId}`}
                  className="bg-white p-3.5 rounded-xl border border-slate-200 hover:border-primary/40 transition-colors flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800">{item.rawLabel}</p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                      {item.value || "—"}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                      <FileText className="w-3 h-3" /> From {item.documentTitle}
                    </p>
                  </div>
                  <Badge variant="neutral">Document Only</Badge>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
