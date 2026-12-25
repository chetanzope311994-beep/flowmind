"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { workflowsApi } from "@/lib/api";
import { cn, statusColor, timeAgo, extractApiError } from "@/lib/utils";
import { Plus, Play, Trash2, GitBranch, ChevronRight, Settings2 } from "lucide-react";
import toast from "react-hot-toast";
import Link from "next/link";

interface Workflow {
  id: number;
  name: string;
  description: string;
  status: string;
  trigger_type: string;
  updated_at: string;
  created_at: string;
}

function WorkflowCard({
  workflow,
  onDelete,
  onRun,
}: {
  workflow: Workflow;
  onDelete: (id: number) => void;
  onRun: (id: number) => void;
}) {
  return (
    <div className="group rounded-xl border border-surface-200 bg-white p-5 shadow-sm transition hover:shadow-md hover:border-brand-200">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50">
            <GitBranch className="h-4 w-4 text-brand-600" />
          </div>
          <div className="min-w-0">
            <Link
              href={`/dashboard/workflows/${workflow.id}`}
              className="block truncate font-semibold text-slate-900 hover:text-brand-600"
            >
              {workflow.name}
            </Link>
            <p className="truncate text-sm text-slate-500">{workflow.description || "No description"}</p>
          </div>
        </div>
        <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium", statusColor(workflow.status))}>
          {workflow.status}
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
        <span>Updated {timeAgo(workflow.updated_at)}</span>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => onRun(workflow.id)}
            className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700 transition"
          >
            <Play className="h-3 w-3" /> Run
          </button>
          <Link
            href={`/dashboard/workflows/${workflow.id}`}
            className="flex items-center gap-1 rounded-lg border border-surface-200 px-2.5 py-1.5 text-slate-600 hover:bg-surface-50 transition"
          >
            <Settings2 className="h-3 w-3" />
          </Link>
          <button
            onClick={() => onDelete(workflow.id)}
            className="flex items-center rounded-lg border border-surface-200 px-2.5 py-1.5 text-red-500 hover:bg-red-50 transition"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateWorkflowModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState("");

  const mutation = useMutation({
    mutationFn: (data: object) => workflowsApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      toast.success("Workflow created");
      onClose();
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      name,
      description,
      definition: { goal, steps: [], variables: {} },
      trigger_type: "manual",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl animate-slide-up">
        <h2 className="font-display text-xl font-bold text-slate-900 mb-4">New Workflow</h2>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Summarize daily reports"
              className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this workflow do?"
              className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">AI Goal</label>
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
              placeholder="Describe what the AI agent should accomplish..."
              className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 resize-none"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-surface-200 py-2 text-sm font-medium text-slate-700 hover:bg-surface-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 rounded-lg bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {mutation.isPending ? "Creating…" : "Create Workflow"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function WorkflowsPage() {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const { data: workflows = [], isLoading } = useQuery({
    queryKey: ["workflows"],
    queryFn: () => workflowsApi.list().then((r) => r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => workflowsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      toast.success("Workflow deleted");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const runMutation = useMutation({
    mutationFn: (id: number) => workflowsApi.run(id, {}),
    onSuccess: () => toast.success("Workflow run started"),
    onError: (err) => toast.error(extractApiError(err)),
  });

  return (
    <div className="animate-fade-in p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">Workflows</h1>
          <p className="mt-1 text-slate-500">
            {workflows.length} workflow{workflows.length !== 1 ? "s" : ""}
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition"
        >
          <Plus className="h-4 w-4" /> New Workflow
        </button>
      </div>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-surface-100" />
          ))}
        </div>
      )}

      {!isLoading && workflows.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-surface-200 py-20 text-center">
          <GitBranch className="mb-4 h-12 w-12 text-surface-200" />
          <h3 className="text-lg font-semibold text-slate-700">No workflows yet</h3>
          <p className="mt-1 text-sm text-slate-400">Create your first AI-powered workflow</p>
          <button
            onClick={() => setShowCreate(true)}
            className="mt-4 flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" /> Create Workflow
          </button>
        </div>
      )}

      {!isLoading && workflows.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {workflows.map((wf: Workflow) => (
            <WorkflowCard
              key={wf.id}
              workflow={wf}
              onDelete={(id) => deleteMutation.mutate(id)}
              onRun={(id) => runMutation.mutate(id)}
            />
          ))}
        </div>
      )}

      {showCreate && <CreateWorkflowModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}
