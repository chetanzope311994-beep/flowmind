"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { workflowsApi } from "@/lib/api";
import { cn, statusColor, formatDate, extractApiError } from "@/lib/utils";
import { Play, Save, ArrowLeft, Clock, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import Link from "next/link";
import dynamic from "next/dynamic";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

export default function WorkflowDetailPage() {
  const { id } = useParams<{ id: string }>();
  const wfId = Number(id);
  const router = useRouter();
  const qc = useQueryClient();

  const { data: workflow, isLoading } = useQuery({
    queryKey: ["workflow", wfId],
    queryFn: () => workflowsApi.get(wfId).then((r) => r.data),
  });

  const { data: runs = [] } = useQuery({
    queryKey: ["runs", wfId],
    queryFn: () => workflowsApi.getRuns(wfId).then((r) => r.data),
    refetchInterval: 5000,
  });

  const [jsonDef, setJsonDef] = useState<string | undefined>(undefined);

  const saveMutation = useMutation({
    mutationFn: (def: object) => workflowsApi.update(wfId, { definition: def }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflow", wfId] });
      toast.success("Saved");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const runMutation = useMutation({
    mutationFn: () => workflowsApi.run(wfId, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["runs", wfId] });
      toast.success("Run started");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const handleSave = () => {
    try {
      const parsed = JSON.parse(jsonDef ?? "{}");
      saveMutation.mutate(parsed);
    } catch {
      toast.error("Invalid JSON — please fix before saving");
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
      </div>
    );
  }

  if (!workflow) {
    return (
      <div className="p-8 text-center text-slate-500">
        Workflow not found.{" "}
        <Link href="/dashboard/workflows" className="text-brand-600 hover:underline">
          Go back
        </Link>
      </div>
    );
  }

  const editorValue = jsonDef ?? JSON.stringify(workflow.definition, null, 2);

  return (
    <div className="animate-fade-in p-8">
      {/* Header */}
      <div className="mb-6 flex items-center gap-4">
        <Link
          href="/dashboard/workflows"
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700"
        >
          <ArrowLeft className="h-4 w-4" /> Workflows
        </Link>
        <span className="text-slate-300">/</span>
        <h1 className="font-display text-2xl font-bold text-slate-900">{workflow.name}</h1>
        <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", statusColor(workflow.status))}>
          {workflow.status}
        </span>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Definition editor */}
        <div className="xl:col-span-2">
          <div className="rounded-xl border border-surface-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-surface-100 px-4 py-3">
              <span className="text-sm font-semibold text-slate-700">Workflow Definition (JSON)</span>
              <div className="flex gap-2">
                <button
                  onClick={handleSave}
                  disabled={saveMutation.isPending}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3 w-3" />
                  {saveMutation.isPending ? "Saving…" : "Save"}
                </button>
                <button
                  onClick={() => runMutation.mutate()}
                  disabled={runMutation.isPending}
                  className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {runMutation.isPending ? "Starting…" : "Run Now"}
                </button>
              </div>
            </div>
            <MonacoEditor
              height="460px"
              language="json"
              value={editorValue}
              onChange={(v) => setJsonDef(v)}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                tabSize: 2,
                scrollBeyondLastLine: false,
                automaticLayout: true,
              }}
            />
          </div>
        </div>

        {/* Run history */}
        <div className="rounded-xl border border-surface-200 bg-white shadow-sm">
          <div className="border-b border-surface-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-700">Run History</h2>
          </div>
          <ul className="divide-y divide-surface-100 overflow-y-auto max-h-[520px]">
            {runs.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-slate-400">No runs yet</li>
            )}
            {runs.map((run: { id: number; status: string; created_at: string; error?: string }) => (
              <li key={run.id} className="flex items-center gap-3 px-4 py-3">
                {run.status === "completed" && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
                {run.status === "failed" && <XCircle className="h-4 w-4 shrink-0 text-red-500" />}
                {(run.status === "pending" || run.status === "running") && (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-500" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 capitalize">{run.status}</p>
                  <p className="flex items-center gap-1 text-xs text-slate-400 mt-0.5">
                    <Clock className="h-3 w-3" />
                    {formatDate(run.created_at)}
                  </p>
                  {run.error && (
                    <p className="mt-0.5 text-xs text-red-500 truncate">{run.error}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
