"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { agentsApi } from "@/lib/api";
import { cn, extractApiError } from "@/lib/utils";
import { Bot, Play, Zap, ChevronDown, ChevronUp, Loader2, CheckCircle2, XCircle, Wrench } from "lucide-react";
import toast from "react-hot-toast";

interface StepResult {
  step: number;
  action: string;
  description: string;
  status: "success" | "error";
  output?: unknown;
  error?: string;
}

interface AgentResult {
  goal: string;
  plan: Array<{ step: number; action: string; description: string }>;
  step_results: StepResult[];
  final_answer: string;
  errors: number;
}

function StepCard({ step }: { step: StepResult }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("rounded-xl border p-4 text-sm transition", step.status === "success" ? "border-emerald-100 bg-emerald-50/50" : "border-red-100 bg-red-50/50")}>
      <div className="flex items-center justify-between gap-3 cursor-pointer" onClick={() => setOpen(!open)}>
        <div className="flex items-center gap-3 min-w-0">
          {step.status === "success"
            ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            : <XCircle className="h-4 w-4 shrink-0 text-red-500" />}
          <span className="font-medium text-slate-800 truncate">
            Step {step.step}: {step.description || step.action}
          </span>
          <span className="shrink-0 rounded bg-white border border-surface-200 px-2 py-0.5 text-xs font-mono text-slate-500">
            {step.action}
          </span>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />}
      </div>
      {open && (
        <div className="mt-3 rounded-lg bg-slate-900 p-3 font-mono text-xs text-green-400 overflow-x-auto max-h-48 overflow-y-auto">
          {step.error
            ? <span className="text-red-400">{step.error}</span>
            : <pre>{JSON.stringify(step.output, null, 2)}</pre>}
        </div>
      )}
    </div>
  );
}

const EXAMPLE_GOALS = [
  "Fetch the latest news about AI and summarize the top 3 stories",
  "Search for information about climate change and extract key statistics",
  "Analyze the text 'FlowMind is a powerful AI automation platform' and classify it",
];

export default function AgentsPage() {
  const [goal, setGoal] = useState("");
  const [result, setResult] = useState<AgentResult | null>(null);
  const [planPreview, setPlanPreview] = useState<AgentResult["plan"] | null>(null);

  const { data: tools = [] } = useQuery({
    queryKey: ["agent-tools"],
    queryFn: () => agentsApi.tools().then((r) => r.data.tools),
  });

  const runMutation = useMutation({
    mutationFn: ({ g }: { g: string }) => agentsApi.run(g, {}),
    onSuccess: (resp) => {
      setResult(resp.data);
      setPlanPreview(null);
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const planMutation = useMutation({
    mutationFn: ({ g }: { g: string }) => agentsApi.plan(g, {}),
    onSuccess: (resp) => setPlanPreview(resp.data.plan),
    onError: (err) => toast.error(extractApiError(err)),
  });

  const isRunning = runMutation.isPending;
  const isPlanning = planMutation.isPending;

  return (
    <div className="animate-fade-in p-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900">AI Agents</h1>
        <p className="mt-1 text-slate-500">Run multi-agent workflows with planner, executor, and tool agents</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Left: input + tools */}
        <div className="space-y-5 xl:col-span-1">
          {/* Goal input */}
          <div className="rounded-xl border border-surface-200 bg-white p-5 shadow-sm">
            <label className="block text-sm font-semibold text-slate-700 mb-2">Agent Goal</label>
            <textarea
              rows={5}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Describe what you want the AI agent to accomplish…"
              className="w-full resize-none rounded-lg border border-surface-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => goal.trim() && planMutation.mutate({ g: goal })}
                disabled={isPlanning || isRunning || !goal.trim()}
                className="flex items-center gap-2 rounded-lg border border-surface-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-surface-50 disabled:opacity-50 transition"
              >
                {isPlanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                Preview Plan
              </button>
              <button
                onClick={() => goal.trim() && runMutation.mutate({ g: goal })}
                disabled={isRunning || !goal.trim()}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition"
              >
                {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {isRunning ? "Running…" : "Run Agent"}
              </button>
            </div>

            {/* Example goals */}
            <div className="mt-4 space-y-1.5">
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Examples</p>
              {EXAMPLE_GOALS.map((eg) => (
                <button
                  key={eg}
                  onClick={() => setGoal(eg)}
                  className="block w-full rounded-lg border border-surface-100 bg-surface-50 px-3 py-2 text-left text-xs text-slate-600 hover:border-brand-200 hover:bg-brand-50 transition"
                >
                  {eg}
                </button>
              ))}
            </div>
          </div>

          {/* Available tools */}
          <div className="rounded-xl border border-surface-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Wrench className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-700">Available Tools</h3>
            </div>
            <ul className="space-y-2">
              {(tools as Array<{ name: string; description: string }>).map((tool) => (
                <li key={tool.name} className="rounded-lg bg-surface-50 px-3 py-2">
                  <p className="font-mono text-xs font-semibold text-brand-700">{tool.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{tool.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: results */}
        <div className="xl:col-span-2 space-y-5">
          {/* Plan preview */}
          {planPreview && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm animate-slide-up">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-800">
                <Zap className="h-4 w-4" /> Plan Preview
              </h3>
              <ol className="space-y-2">
                {planPreview.map((s) => (
                  <li key={s.step} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-200 text-xs font-bold text-amber-800">
                      {s.step}
                    </span>
                    <div>
                      <span className="font-medium text-slate-800">{s.description}</span>
                      <span className="ml-2 font-mono text-xs text-amber-600">({s.action})</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Running state */}
          {isRunning && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-brand-200 bg-brand-50 py-16 animate-fade-in">
              <div className="relative mb-4">
                <Bot className="h-12 w-12 text-brand-300" />
                <Loader2 className="absolute -right-1 -top-1 h-5 w-5 animate-spin text-brand-600" />
              </div>
              <p className="font-semibold text-brand-700">Agent is working…</p>
              <p className="mt-1 text-sm text-brand-500">Planning → Executing → Synthesizing</p>
            </div>
          )}

          {/* Results */}
          {result && !isRunning && (
            <div className="space-y-4 animate-slide-up">
              {/* Final answer */}
              <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Bot className="h-5 w-5 text-brand-600" />
                  <h3 className="font-semibold text-slate-900">Final Answer</h3>
                  {result.errors > 0 && (
                    <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-600">
                      {result.errors} step{result.errors !== 1 ? "s" : ""} failed
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{result.final_answer}</p>
              </div>

              {/* Step breakdown */}
              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-600">
                  Step Breakdown ({result.step_results.length} steps)
                </h3>
                <div className="space-y-3">
                  {result.step_results.map((step) => (
                    <StepCard key={step.step} step={step} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Empty state */}
          {!result && !isRunning && !planPreview && (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-surface-200 py-20 text-center">
              <Bot className="mb-4 h-14 w-14 text-surface-200" />
              <h3 className="text-lg font-semibold text-slate-600">Ready to run</h3>
              <p className="mt-1 text-sm text-slate-400">Enter a goal and hit "Run Agent" to start</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
