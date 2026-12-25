import { Zap } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex">
      {/* Left brand panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-surface-900 p-12 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
            <Zap className="h-5 w-5 text-white" strokeWidth={2.5} />
          </div>
          <span className="font-display text-xl font-bold">FlowMind</span>
        </div>

        <div>
          <blockquote className="font-display text-3xl font-bold leading-snug text-white/90">
            "Automate the complex.<br />Focus on what matters."
          </blockquote>
          <p className="mt-4 text-base text-white/50 leading-relaxed max-w-sm">
            Multi-agent AI pipelines, intelligent document processing, and workflow automation — all in one platform.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm text-white/40">
          <span>Privacy</span>
          <span>·</span>
          <span>Terms</span>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex flex-1 items-center justify-center bg-surface-50 p-6">
        {children}
      </div>
    </div>
  );
}
