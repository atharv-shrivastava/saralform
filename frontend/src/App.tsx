import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { FileText, Shield, Sparkles, CheckCircle2 } from "lucide-react";

export function App() {
  return (
    <Router>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <header className="border-b bg-white/80 backdrop-blur-md sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-white shadow-md shadow-primary/20">
                <FileText className="w-5 h-5" />
              </div>
              <span className="font-bold text-xl tracking-tight text-slate-900">
                Saral<span className="text-primary">Form</span>
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                <Sparkles className="w-3.5 h-3.5" /> Phase 1 Setup Ready
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-12">
          <div className="text-center space-y-4 mb-10">
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl text-slate-900">
              Your Documents. Your Applications. <span className="text-primary">Simplified.</span>
            </h1>
            <p className="max-w-2xl mx-auto text-lg text-slate-600">
              SaralForm AI platform: centralized document vault, intelligent OCR extraction, and smart semantic form-filling assistant.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
            <div className="p-6 bg-white rounded-2xl border border-slate-200/80 shadow-card">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-lg text-slate-900 mb-1">Document Vault</h3>
              <p className="text-sm text-slate-500">
                Securely store Aadhaar, PAN, marksheets, and identity certificates with zero public exposure.
              </p>
            </div>

            <div className="p-6 bg-white rounded-2xl border border-slate-200/80 shadow-card">
              <div className="w-10 h-10 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center mb-4">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-lg text-slate-900 mb-1">OCR & AI Intelligence</h3>
              <p className="text-sm text-slate-500">
                Extract high-confidence structured facts, detect missing fields, and flag potential conflicts.
              </p>
            </div>

            <div className="p-6 bg-white rounded-2xl border border-slate-200/80 shadow-card">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-lg text-slate-900 mb-1">Human-in-the-Loop</h3>
              <p className="text-sm text-slate-500">
                Never submits forms or executes irreversible steps without explicit user approval.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-card">
            <h2 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              System Architecture & Module Status
            </h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-700">Frontend Foundation</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">React 18 + TS + Tailwind + Vite Ready</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-700">Backend API Architecture</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">FastAPI + Pydantic + SQLAlchemy Configured</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="font-medium text-slate-700">Database & Storage</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-medium">PostgreSQL (Production) / SQLite (Dev Adapter)</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700">Document Security & Isolation</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">JWT User Boundaries & Protected Storage</span>
              </div>
            </div>
          </div>
        </main>
      </div>
    </Router>
  );
}

export default App;
