import React from "react";
import { Link } from "react-router-dom";
import { 
  FileText, 
  Sparkles, 
  ShieldCheck, 
  Layers, 
  Lock, 
  ArrowRight, 
  CheckCircle2, 
  FileSpreadsheet, 
  Bot, 
  Clock 
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";

export function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-24 lg:pt-28 lg:pb-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-primary border border-indigo-200/80 shadow-subtle animate-in fade-in slide-in-from-top-4 duration-500">
              <Sparkles className="w-3.5 h-3.5" />
              Next-Gen AI Document & Application Assistant
            </div>

            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.15]">
              Your Documents. Your Applications.{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent">
                Simplified.
              </span>
            </h1>

            <p className="text-lg sm:text-xl text-slate-600 font-normal leading-relaxed">
              Tired of retyping your name, Aadhaar, PAN, and certificates across every government and college form? 
              SaralForm securely extracts your data with OCR and AI, maps fields automatically, and puts you in full control.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
              <Link to="/register">
                <Button size="lg" className="w-full sm:w-auto shadow-floating">
                  Get Started Free <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Explore Features
                </Button>
              </a>
            </div>

            <div className="pt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 font-medium">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> AES-256 Vault Isolation
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-primary" /> Never Auto-Submits
              </span>
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-accent" /> Gemini & Tesseract Powered
              </span>
            </div>
          </div>
        </div>

        {/* Subtle background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl pointer-events-none -z-0" />
      </section>

      {/* How it Works Section */}
      <section id="how-it-works" className="py-20 bg-white border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Workflow</h2>
            <h3 className="text-3xl font-extrabold text-slate-900 tracking-tight">How SaralForm Works</h3>
            <p className="text-sm text-slate-600 mt-2">
              A 4-step intelligent pipeline keeping you in full review of all personal data.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center font-bold text-sm mb-4">
                1
              </div>
              <h4 className="font-semibold text-base text-slate-900 mb-2">Upload Documents</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Upload your Aadhaar, PAN, marksheets, and certificates to your private, encrypted vault.
              </p>
            </div>

            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm mb-4">
                2
              </div>
              <h4 className="font-semibold text-base text-slate-900 mb-2">OCR & Fact Extraction</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                High-precision OCR and AI structure your names, dates, numbers, and attach confidence scores.
              </p>
            </div>

            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold text-sm mb-4">
                3
              </div>
              <h4 className="font-semibold text-base text-slate-900 mb-2">Smart Semantic Mapping</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Select an application form; SaralForm maps extracted facts to fields and flags missing criteria.
              </p>
            </div>

            <div className="relative p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm mb-4">
                4
              </div>
              <h4 className="font-semibold text-base text-slate-900 mb-2">Review & Approve</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Review suggested values, verify against source document previews, and approve each entry safely.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Features */}
      <section id="features" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Features</h2>
            <h3 className="text-3xl font-extrabold text-slate-900 tracking-tight">Everything you need to apply with confidence</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-card">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-primary flex items-center justify-center mb-6">
                <FileText className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-slate-900 mb-2">Centralized Document Vault</h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Keep all your academic, identity, and financial documents organized with automatic category sorting and preview.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-card">
              <div className="w-12 h-12 rounded-xl bg-sky-50 text-accent flex items-center justify-center mb-6">
                <Sparkles className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-slate-900 mb-2">Conflict & Quality Detection</h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Detects blurry scans, unreadable pages, and discrepancies between different IDs before you submit.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-card">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-6">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-slate-900 mb-2">AI Application Assistant</h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Chat with an AI assistant that explains complex eligibility criteria and answers questions about your uploaded documents.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Human-in-the-Loop */}
      <section id="security" className="py-20 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-br from-slate-900 to-indigo-950 rounded-3xl p-8 sm:p-14 text-white shadow-floating">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 mb-6">
                <ShieldCheck className="w-4 h-4" /> 100% User Verification Guarantee
              </div>
              <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-4">
                Strict Human-in-the-Loop Architecture
              </h3>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-8">
                SaralForm never submits applications, never processes payments, and never performs irreversible actions automatically. Low-confidence OCR results are flagged for your review, and raw documents are stored under strict per-user authorization boundaries.
              </p>
              <Link to="/register">
                <Button size="lg" className="bg-white text-slate-900 hover:bg-slate-100">
                  Create Your Free Vault
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
