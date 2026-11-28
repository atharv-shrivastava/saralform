import React, { useState } from "react";
import { Puzzle, KeyRound, ShieldCheck, CheckCircle2, Copy, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import apiClient, { extractApiError, unwrapData } from "@/lib/api";

export function ExtensionPage() {
  const [handoff, setHandoff] = useState<{
    handoffCode: string;
    expiresAt: string;
    instructions: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generateCode = async () => {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiClient.post("/auth/extension-handoff");
      setHandoff(
        unwrapData<{ handoffCode: string; expiresAt: string; instructions: string }>(res.data)
      );
    } catch (err) {
      setError(extractApiError(err, "Could not generate pairing code.").message);
    } finally {
      setLoading(false);
    }
  };

  const copyCode = async () => {
    if (!handoff) return;
    await navigator.clipboard.writeText(handoff.handoffCode);
    setCopied(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Browser Extension Onboarding</h1>
        <p className="text-sm text-slate-500 mt-1">
          Connect the Chrome/Edge Manifest V3 extension (Workstream 3) to your verified General Profile using a short-lived one-time pairing handoff.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-primary" />
              One-Time Extension Sign-In Handoff
            </CardTitle>
            <CardDescription className="text-xs">
              The extension authenticates directly with your Core API session via <code>/api/v1/auth/extension-exchange</code>. It never asks for or stores any Gemini API key.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button onClick={generateCode} isLoading={loading}>
              Generate 5-Minute Pairing Code
            </Button>

            {handoff && (
              <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-indigo-800">
                    One-Time Code
                  </span>
                  <Badge variant="primary">Expires {new Date(handoff.expiresAt).toLocaleTimeString()}</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-white px-3.5 py-2 rounded-lg border border-indigo-200 font-mono text-sm font-bold text-slate-900">
                    {handoff.handoffCode}
                  </code>
                  <Button size="sm" variant="outline" onClick={copyCode}>
                    <Copy className="w-3.5 h-3.5 mr-1" /> {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                <p className="text-xs text-indigo-900">{handoff.instructions}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Puzzle className="w-4 h-4 text-primary" />
              Installation &amp; Packaged Build Output
            </CardTitle>
            <CardDescription className="text-xs">
              Download the packaged Chrome / Edge Manifest V3 extension and connect it to this account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <a
              href="https://github.com/atharv-shrivastava/saralform/releases/download/saralform-extension-v1.0.0/formsaathi-extension-v1.0.0.zip"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Download SaralForm extension (.zip)
            </a>
            <ol className="list-decimal list-inside space-y-1.5">
              <li>Extract the downloaded ZIP to a folder on your computer.</li>
              <li>
                Open <code>chrome://extensions</code> (or <code>edge://extensions</code>) and enable{" "}
                <strong>Developer mode</strong>.
              </li>
              <li>
                Click <strong>Load unpacked</strong> and select the extracted folder containing <code>manifest.json</code>.
              </li>
              <li>
                Open the extension's <strong>Settings</strong>. The API and web-app URLs are prefilled for SaralForm.
                Save once and allow the browser's API access permission prompt.
              </li>
              <li>
                Use <strong>Sign in to SaralForm</strong>, generate a five-minute pairing code on the web app,
                paste it into the extension, then scan a supported form.
              </li>
            </ol>
            <p className="text-xs text-slate-500">
              API: <code>https://saralform-api.vercel.app</code> · Web: <code>https://saralform-web.vercel.app</code>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-emerald-200 bg-emerald-50/40">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2 text-emerald-950">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Strict Extension Safety &amp; Control Guarantees
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-emerald-900">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Only eligible empty text/select/date controls are scanned. Passwords, OTPs, CAPTCHAs, file inputs, radio buttons, checkboxes, and feedback textareas are excluded.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>Fill all safe fields</strong> fills only <code>READY</code> mappings after your deliberate click. <code>REVIEW</code> items need individual approval; <code>SKIPPED</code> stays untouched; forms are never auto-submitted.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
