import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  UserCheck,
  FolderLock,
  FileCheck2,
  GitCompareArrows,
  FileSpreadsheet,
  Puzzle,
  ShieldCheck,
  LogOut,
  FileText,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

const navigationItems = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "General Profile", href: "/profile", icon: UserCheck },
  { name: "Document Vault", href: "/vault", icon: FolderLock },
  { name: "Document Review", href: "/review", icon: FileCheck2 },
  { name: "Conflicts", href: "/conflicts", icon: GitCompareArrows },
  { name: "Applications", href: "/applications", icon: FileSpreadsheet },
  { name: "Browser Extension", href: "/extension", icon: Puzzle },
  { name: "Privacy Centre", href: "/privacy", icon: ShieldCheck },
];

interface SidebarProps {
  openConflictsCount?: number;
  pendingReviewCount?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  openConflictsCount = 0,
  pendingReviewCount = 0,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const displayName = user?.fullName || user?.full_name || "Applicant";

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200/80 bg-white flex flex-col shrink-0 transition-transform duration-200 lg:static lg:translate-x-0 lg:h-screen lg:sticky lg:top-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-white shadow-md shadow-primary/20">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900 block leading-tight">
                Saral<span className="text-primary">Form</span>
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                FormSaathi Core Platform
              </span>
            </div>
          </div>
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const badgeCount =
              item.href === "/conflicts"
                ? openConflictsCount
                : item.href === "/review"
                ? pendingReviewCount
                : 0;

            return (
              <NavLink
                key={item.name}
                to={item.href}
                end={item.href === "/dashboard"}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  cn(
                    "flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary-light text-primary font-semibold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.name}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={cn(
                      "px-2 py-0.5 text-[11px] font-bold rounded-full",
                      item.href === "/conflicts"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-indigo-100 text-primary"
                    )}
                  >
                    {badgeCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 mb-2">
            <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
              {displayName[0]?.toUpperCase() || "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-400 truncate">
                {user?.email || "user@saralform.local"}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
