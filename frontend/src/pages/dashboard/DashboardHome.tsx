import React from "react";
import { Link } from "react-router-dom";
import { 
  FolderLock, 
  Sparkles, 
  FileSpreadsheet, 
  CheckCircle2, 
  ArrowUpRight, 
  Clock, 
  Upload, 
  FileText,
  AlertCircle
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";

export function DashboardHome() {
  const { user } = useAuth();

  const stats = [
    { name: "Uploaded Documents", value: "4", change: "+1 today", icon: FolderLock, color: "text-primary", bg: "bg-indigo-50" },
    { name: "Extracted Facts", value: "28", change: "96% avg confidence", icon: Sparkles, color: "text-accent", bg: "bg-sky-50" },
    { name: "Active Applications", value: "2", change: "1 due in 3 days", icon: FileSpreadsheet, color: "text-amber-600", bg: "bg-amber-50" },
    { name: "Completed Applications", value: "3", change: "All approved", icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
  ];

  const recentDocuments = [
    { id: "doc-1", name: "Aadhaar_Card_Front_Back.pdf", category: "Identity", date: "Today, 11:20 AM", status: "completed", facts: 8 },
    { id: "doc-2", name: "PAN_Card_Scanned.png", category: "Tax & ID", date: "Yesterday", status: "completed", facts: 6 },
    { id: "doc-3", name: "Class_12_Marksheet.pdf", category: "Education", date: "Nov 25, 2026", status: "completed", facts: 11 },
    { id: "doc-4", name: "Income_Certificate_2026.pdf", category: "Income", date: "Nov 20, 2026", status: "completed", facts: 5 },
  ];

  const activeApplications = [
    {
      id: "app-1",
      title: "State Merit Scholarship 2026-27",
      portal: "National Scholarship Portal (NSP)",
      category: "Scholarship",
      progress: 85,
      missingFields: 1,
      deadline: "Dec 15, 2026",
    },
    {
      id: "app-2",
      title: "Graduate Admission Form 2026",
      portal: "Central University Portal",
      category: "Admission",
      progress: 60,
      missingFields: 3,
      deadline: "Dec 20, 2026",
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-gradient-to-r from-primary to-secondary rounded-2xl text-white shadow-floating">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.full_name || "Applicant"}!
          </h1>
          <p className="text-indigo-100 text-sm mt-1">
            Your document vault is ready. You have 2 applications in progress with high matching confidence.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/vault">
            <Button variant="secondary" size="sm" className="bg-white/10 hover:bg-white/20 text-white border-0">
              <Upload className="w-4 h-4 mr-2" /> Upload Document
            </Button>
          </Link>
          <Link to="/applications">
            <Button size="sm" className="bg-white text-primary hover:bg-slate-100 shadow-subtle">
              New Application
            </Button>
          </Link>
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.name}>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{stat.name}</p>
                    <p className="text-2xl font-extrabold text-slate-900 mt-1">{stat.value}</p>
                  </div>
                  <div className={`w-11 h-11 rounded-xl ${stat.bg} ${stat.color} flex items-center justify-center`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-center text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{stat.change}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Active Applications */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Active Applications</h2>
            <Link to="/applications" className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center">
              View all <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </Link>
          </div>

          <div className="space-y-4">
            {activeApplications.map((app) => (
              <Card key={app.id}>
                <CardContent className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm sm:text-base">{app.title}</h3>
                        <Badge variant="primary">{app.category}</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{app.portal}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Due: {app.deadline}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                      <span>Completion Readiness</span>
                      <span className="font-bold text-primary">{app.progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-500"
                        style={{ width: `${app.progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    {app.missingFields > 0 ? (
                      <span className="text-amber-600 font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> {app.missingFields} field needs document verification
                      </span>
                    ) : (
                      <span className="text-emerald-600 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> All fields mapped & verified
                      </span>
                    )}

                    <Link to={`/applications?id=${app.id}`}>
                      <Button variant="secondary" size="sm" className="h-7 text-xs">
                        Continue Form
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Recent Vault Documents */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Recent Vault Documents</h2>
            <Link to="/vault" className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center">
              Open Vault <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </Link>
          </div>

          <Card>
            <CardContent className="p-4 divide-y divide-slate-100">
              {recentDocuments.map((doc) => (
                <div key={doc.id} className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-800 line-clamp-1">{doc.name}</p>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                        <span>{doc.category}</span>
                        <span>•</span>
                        <span>{doc.facts} facts extracted</span>
                      </div>
                    </div>
                  </div>
                  <Badge variant="success" className="text-[10px] shrink-0">
                    Verified
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
