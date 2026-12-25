"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  GitBranch,
  FileText,
  Bot,
  Settings,
  LogOut,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store";
import { useRouter } from "next/navigation";

const NAV = [
  { href: "/dashboard",           label: "Dashboard",   icon: LayoutDashboard },
  { href: "/dashboard/workflows", label: "Workflows",   icon: GitBranch },
  { href: "/dashboard/documents", label: "Documents",   icon: FileText },
  { href: "/dashboard/agents",    label: "AI Agents",   icon: Bot },
  { href: "/dashboard/settings",  label: "Settings",    icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/auth/login");
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-surface-200 bg-white">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2.5 border-b border-surface-200 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
          <Zap className="h-4 w-4 text-white" strokeWidth={2.5} />
        </div>
        <span className="font-display text-lg font-700 tracking-tight text-slate-900">
          FlowMind
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-0.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/dashboard"
              ? pathname === href
              : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                    active
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-surface-100 hover:text-slate-900"
                  )}
                >
                  <Icon
                    className={cn("h-4 w-4 shrink-0", active ? "text-brand-600" : "text-slate-400")}
                  />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* User footer */}
      <div className="border-t border-surface-200 p-3">
        <div className="mb-2 rounded-lg px-3 py-2">
          <p className="text-sm font-medium text-slate-900 truncate">{user?.full_name}</p>
          <p className="text-xs text-slate-500 truncate">{user?.email}</p>
          <span className="mt-1 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 capitalize">
            {user?.plan ?? "free"}
          </span>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
