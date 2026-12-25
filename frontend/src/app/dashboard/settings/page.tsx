"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import { extractApiError } from "@/lib/utils";
import { User, Lock, BarChart3, Loader2, Check } from "lucide-react";
import toast from "react-hot-toast";

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-surface-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2.5 mb-5">
        <Icon className="h-5 w-5 text-brand-600" />
        <h2 className="font-semibold text-slate-900">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const { user, fetchMe } = useAuthStore();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  const { data: usage } = useQuery({
    queryKey: ["usage"],
    queryFn: () => usersApi.usage().then((r) => r.data),
  });

  const profileMutation = useMutation({
    mutationFn: (data: object) => usersApi.update(data),
    onSuccess: async () => {
      await fetchMe();
      toast.success("Profile updated");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const passwordMutation = useMutation({
    mutationFn: (pw: string) => usersApi.update({ password: pw }),
    onSuccess: () => {
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      toast.success("Password changed");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    profileMutation.mutate({ full_name: fullName });
  };

  const handlePasswordSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) return toast.error("Passwords do not match");
    if (newPw.length < 8) return toast.error("Password must be at least 8 characters");
    passwordMutation.mutate(newPw);
  };

  const totalTokens = usage?.breakdown?.reduce(
    (s: number, b: { total_tokens: number }) => s + (b.total_tokens || 0), 0
  ) ?? 0;
  const totalCost = usage?.breakdown?.reduce(
    (s: number, b: { total_cost_usd: number }) => s + (b.total_cost_usd || 0), 0
  ) ?? 0;

  const input = "w-full rounded-lg border border-surface-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100";
  const btn = "flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition";

  return (
    <div className="animate-fade-in p-8 max-w-2xl">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900">Settings</h1>
        <p className="mt-1 text-slate-500">Manage your account and preferences</p>
      </div>

      <div className="space-y-6">
        {/* Profile */}
        <Section title="Profile" icon={User}>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <Field label="Email">
              <input value={user?.email ?? ""} disabled className={`${input} bg-surface-50 text-slate-500`} />
            </Field>
            <Field label="Full Name">
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} />
            </Field>
            <Field label="Plan">
              <div className="flex items-center gap-3">
                <span className="inline-block rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700 capitalize">
                  {user?.plan ?? "free"}
                </span>
                {user?.plan === "free" && (
                  <span className="text-sm text-slate-500">Upgrade for more tokens and features</span>
                )}
              </div>
            </Field>
            <button type="submit" className={btn} disabled={profileMutation.isPending}>
              {profileMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save Changes
            </button>
          </form>
        </Section>

        {/* Password */}
        <Section title="Change Password" icon={Lock}>
          <form onSubmit={handlePasswordSave} className="space-y-4">
            <Field label="New Password">
              <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={input} placeholder="Min. 8 characters" />
            </Field>
            <Field label="Confirm New Password">
              <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className={input} placeholder="Repeat password" />
            </Field>
            <button type="submit" className={btn} disabled={passwordMutation.isPending || !newPw}>
              {passwordMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Update Password
            </button>
          </form>
        </Section>

        {/* Usage */}
        <Section title="Usage & Billing" icon={BarChart3}>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="rounded-lg bg-surface-50 p-4">
              <p className="text-2xl font-bold text-slate-900">{totalTokens.toLocaleString()}</p>
              <p className="text-sm text-slate-500 mt-0.5">Total tokens used</p>
            </div>
            <div className="rounded-lg bg-surface-50 p-4">
              <p className="text-2xl font-bold text-slate-900">${totalCost.toFixed(4)}</p>
              <p className="text-sm text-slate-500 mt-0.5">Estimated cost</p>
            </div>
          </div>
          {usage?.breakdown && usage.breakdown.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-100 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  <th className="pb-2">Action</th>
                  <th className="pb-2 text-right">Count</th>
                  <th className="pb-2 text-right">Tokens</th>
                  <th className="pb-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-50">
                {usage.breakdown.map((b: { action: string; count: number; total_tokens: number; total_cost_usd: number }) => (
                  <tr key={b.action}>
                    <td className="py-2 capitalize text-slate-700">{b.action.replace(/_/g, " ")}</td>
                    <td className="py-2 text-right text-slate-600">{b.count}</td>
                    <td className="py-2 text-right text-slate-600">{b.total_tokens.toLocaleString()}</td>
                    <td className="py-2 text-right text-slate-600">${b.total_cost_usd.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {(!usage?.breakdown || usage.breakdown.length === 0) && (
            <p className="text-sm text-slate-400 text-center py-4">No usage recorded yet</p>
          )}
        </Section>
      </div>
    </div>
  );
}
