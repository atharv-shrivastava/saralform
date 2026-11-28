import React from "react";
import { Link } from "react-router-dom";
import { FileText, Shield, Heart } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white">
                <FileText className="w-4 h-4" />
              </div>
              <span className="font-bold text-lg text-slate-900">
                Saral<span className="text-primary">Form</span>
              </span>
            </div>
            <p className="text-sm text-slate-500">
              AI-powered smart application & document assistant designed for accurate, error-free form completion.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-3">Product</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li><a href="#features" className="hover:text-primary">Document Vault</a></li>
              <li><a href="#features" className="hover:text-primary">OCR Extraction</a></li>
              <li><a href="#features" className="hover:text-primary">Smart Field Mapping</a></li>
              <li><a href="#features" className="hover:text-primary">Application Tracker</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-3">Security</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li><a href="#security" className="hover:text-primary">Data Privacy & Vault</a></li>
              <li><a href="#security" className="hover:text-primary">Human-in-the-Loop</a></li>
              <li><a href="#security" className="hover:text-primary">No Auto-Submission</a></li>
              <li><a href="#security" className="hover:text-primary">User Data Isolation</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-3">College Major Project</h4>
            <p className="text-sm text-slate-500 mb-2">
              Engineered with FastAPI, PostgreSQL, React, and Gemini AI.
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
              <Shield className="w-3.5 h-3.5" /> Production Ready
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <p>© {new Date().getFullYear()} SaralForm. Built for secure application simplification.</p>
          <p className="mt-2 sm:mt-0 flex items-center gap-1">
            Made with <Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" /> for seamless governance & education.
          </p>
        </div>
      </div>
    </footer>
  );
}
