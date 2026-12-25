import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatDistanceToNow, format } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function timeAgo(date: string | Date): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true });
}

export function formatDate(date: string | Date): string {
  return format(new Date(date), "MMM d, yyyy 'at' h:mm a");
}

export function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 1) + "…";
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export function statusColor(status: string): string {
  const map: Record<string, string> = {
    pending:    "text-amber-600 bg-amber-50 border-amber-200",
    running:    "text-blue-600 bg-blue-50 border-blue-200",
    processing: "text-blue-600 bg-blue-50 border-blue-200",
    completed:  "text-emerald-600 bg-emerald-50 border-emerald-200",
    done:       "text-emerald-600 bg-emerald-50 border-emerald-200",
    active:     "text-emerald-600 bg-emerald-50 border-emerald-200",
    failed:     "text-red-600 bg-red-50 border-red-200",
    error:      "text-red-600 bg-red-50 border-red-200",
    draft:      "text-slate-600 bg-slate-100 border-slate-200",
    cancelled:  "text-slate-500 bg-slate-50 border-slate-200",
    paused:     "text-orange-600 bg-orange-50 border-orange-200",
  };
  return map[status] ?? "text-slate-600 bg-slate-100 border-slate-200";
}

export function extractApiError(err: unknown): string {
  if (err && typeof err === "object" && "response" in err) {
    const resp = (err as { response?: { data?: { detail?: string } } }).response;
    return resp?.data?.detail ?? "An unexpected error occurred";
  }
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred";
}
