"use client";

import { useQuery } from "@tanstack/react-query";
import { workflowsApi, documentsApi, usersApi } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import { GitBranch, FileText, Zap, TrendingUp, ArrowRight, Clock } from "lucide-react";
import Link from "next/link";
import { timeAgo, statusColor } from "@/lib/utils";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const { user } = useAuthStore();

  const { data: workflows } = useQuery({
    queryKey: ["workflows"],
    queryFn: () => workflowsApi.list().then((r) => r.data),
  });

  const { data: documents } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentsApi.list().then((r) => r.data),
  });

  const { data: usage } = useQuery({
    queryKey: ["usage"],
    queryFn: () => usersApi.usage().then((r) => r.data),
  });

  const stats = [
    {
      label: "Total Workflows",
      value: workflows?.length ?? "—",
      icon: GitBranch,
      color: "text-brand-600",
      bg: "bg-brand-50",
      href: "/dashboard/workflows",
    },
    {
      label: "Documents",
      value: documents?.length ?? "—",
      icon: FileText,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
      href: "/dashboard/documents",
    },
    {
      label: "Agent Runs",
      value: usage?.breakdown?.find((b: { action: string }) => b.action === "agent_call")?.count ?? 0,
      icon: Zap,
      color: "text-violet-600",
      bg: "bg-violet-50",
      href: "/dashboard/agents",
    },
    {
      label: "Tokens Used",
      value: (usage?.breakdown?.reduce((s: number, b: { total_tokens: number }) => s + (b.total_tokens || 0), 0) ?? 0).toLocaleString(),
      icon: TrendingUp,
      color: "text-amber-600",
      bg: "bg-amber-50",
      href: "#",
    },
  ];

  const recentWorkflows = (workflows ?? []).slice(0, 5);
  const recentDocs = (documents ?? []).slice(0, 5);

  return (
    <div className="animate-fade-in p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900">
          Good {getGreeting()}, {user?.full_name?.split(" ")[0]}
        </h1>
        <p className="mt-1 text-slate-500">Here's what's happening in your workspace.</p>
      </div>

      {/* Stats */}
      <div className="mb-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="group rounded-xl border border-surface-200 bg-white p-5 shadow-sm transition hover:shadow-md hover:-translate-y-0.5"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", s.bg)}>
                <s.icon className={cn("h-5 w-5", s.color)} />
              </span>
              <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:text-slate-500" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{s.value}</div>
            <div className="mt-0.5 text-sm text-slate-500">{s.label}</div>
          </Link>
        ))}
      </div>

      {/* Two-column recent activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent workflows */}
        <div className="rounded-xl border border-surface-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-surface-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Recent Workflows</h2>
            <Link href="/dashboard/workflows" className="text-sm text-brand-600 hover:underline">
              View all →
            </Link>
          </div>
          <ul className="divide-y divide-surface-100">
            {recentWorkflows.length === 0 && (
              <li className="px-5 py-8 text-center text-sm text-slate-400">
                No workflows yet.{" "}
                <Link href="/dashboard/workflows" className="text-brand-600 hover:underline">
                  Create one →
                </Link>
              </li>
            )}
            {recentWorkflows.map((wf: { id: number; name: string; status: string; updated_at: string }) => (
              <li key={wf.id} className="flex items-center justify-between px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{wf.name}</p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                    <Clock className="h-3 w-3" />
                    {timeAgo(wf.updated_at)}
                  </p>
                </div>
                <span className={cn("ml-3 shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium", statusColor(wf.status))}>
                  {wf.status}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Recent documents */}
        <div className="rounded-xl border border-surface-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-surface-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Recent Documents</h2>
            <Link href="/dashboard/documents" className="text-sm text-brand-600 hover:underline">
              View all →
            </Link>
          </div>
          <ul className="divide-y divide-surface-100">
            {recentDocs.length === 0 && (
              <li className="px-5 py-8 text-center text-sm text-slate-400">
                No documents yet.{" "}
                <Link href="/dashboard/documents" className="text-brand-600 hover:underline">
                  Upload one →
                </Link>
              </li>
            )}
            {recentDocs.map((doc: { id: number; filename: string; status: string; file_type: string; created_at: string }) => (
              <li key={doc.id} className="flex items-center justify-between px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{doc.filename}</p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                    <span className="uppercase font-semibold">{doc.file_type}</span>
                    <span>·</span>
                    {timeAgo(doc.created_at)}
                  </p>
                </div>
                <span className={cn("ml-3 shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium", statusColor(doc.status))}>
                  {doc.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}
