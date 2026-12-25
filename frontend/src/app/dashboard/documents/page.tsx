"use client";

import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { documentsApi } from "@/lib/api";
import { cn, statusColor, timeAgo, formatBytes, extractApiError } from "@/lib/utils";
import { Upload, FileText, Trash2, RefreshCw, Eye, X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

interface Doc {
  id: number;
  filename: string;
  file_type: string;
  file_size: number;
  status: string;
  summary?: string;
  classification?: string;
  created_at: string;
}

function DocDetailModal({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const { data: full, isLoading } = useQuery({
    queryKey: ["document", doc.id],
    queryFn: () => documentsApi.get(doc.id).then((r) => r.data),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm animate-fade-in p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl animate-slide-up max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-surface-100 px-5 py-4">
          <h2 className="font-semibold text-slate-900 truncate">{doc.filename}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 space-y-4">
          {isLoading && <Loader2 className="h-6 w-6 animate-spin text-brand-400 mx-auto" />}
          {full && (
            <>
              <div className="flex gap-3 flex-wrap">
                <InfoBadge label="Type" value={full.file_type.toUpperCase()} />
                <InfoBadge label="Size" value={formatBytes(full.file_size)} />
                <InfoBadge label="Status" value={full.status} />
                {full.classification && <InfoBadge label="Category" value={full.classification} />}
              </div>
              {full.summary && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">AI Summary</h3>
                  <p className="rounded-lg bg-surface-50 px-4 py-3 text-sm text-slate-700 leading-relaxed">
                    {full.summary}
                  </p>
                </div>
              )}
              {full.extracted_text && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Extracted Text (preview)</h3>
                  <pre className="rounded-lg bg-slate-900 text-green-400 px-4 py-3 text-xs overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto font-mono">
                    {full.extracted_text.slice(0, 1500)}{full.extracted_text.length > 1500 ? "\n…" : ""}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-100 px-3 py-1.5">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-sm font-medium text-slate-700 capitalize">{value}</p>
    </div>
  );
}

export default function DocumentsPage() {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedDoc, setSelectedDoc] = useState<Doc | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentsApi.list().then((r) => r.data),
    refetchInterval: 8000,
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => documentsApi.upload(file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      toast.success("Document uploaded and queued for processing");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => documentsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      toast.success("Document deleted");
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const reprocessMutation = useMutation({
    mutationFn: (id: number) => documentsApi.reprocess(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      toast.success("Reprocessing started");
    },
  });

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => uploadMutation.mutate(f));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="animate-fade-in p-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900">Documents</h1>
        <p className="mt-1 text-slate-500">Upload PDFs, CSVs, and text files for AI processing</p>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "mb-8 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed py-10 transition-all",
          isDragging
            ? "border-brand-400 bg-brand-50"
            : "border-surface-200 bg-white hover:border-brand-300 hover:bg-brand-50/50"
        )}
      >
        <Upload className={cn("mb-3 h-8 w-8", isDragging ? "text-brand-500" : "text-slate-300")} />
        <p className="text-sm font-medium text-slate-700">
          {uploadMutation.isPending ? "Uploading…" : "Drop files here or click to browse"}
        </p>
        <p className="mt-1 text-xs text-slate-400">PDF, CSV, TXT, DOCX — up to 50 MB</p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.csv,.txt,.docx,.xlsx"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {/* Document list */}
      {isLoading && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-100" />
          ))}
        </div>
      )}

      {!isLoading && docs.length === 0 && (
        <div className="py-16 text-center text-slate-400">No documents uploaded yet</div>
      )}

      {!isLoading && docs.length > 0 && (
        <div className="space-y-3">
          {docs.map((doc: Doc) => (
            <div
              key={doc.id}
              className="group flex items-center gap-4 rounded-xl border border-surface-200 bg-white p-4 shadow-sm hover:shadow-md transition"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                <FileText className="h-5 w-5 text-slate-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate font-medium text-slate-900">{doc.filename}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {doc.file_type.toUpperCase()} · {formatBytes(doc.file_size)} · {timeAgo(doc.created_at)}
                  {doc.classification && ` · ${doc.classification}`}
                </p>
              </div>
              <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium", statusColor(doc.status))}>
                {doc.status === "processing" && <Loader2 className="inline h-3 w-3 animate-spin mr-1" />}
                {doc.status}
              </span>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => setSelectedDoc(doc)}
                  className="rounded-lg border border-surface-200 p-2 text-slate-500 hover:bg-surface-50"
                  title="View"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => reprocessMutation.mutate(doc.id)}
                  className="rounded-lg border border-surface-200 p-2 text-slate-500 hover:bg-surface-50"
                  title="Reprocess"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => deleteMutation.mutate(doc.id)}
                  className="rounded-lg border border-surface-200 p-2 text-red-400 hover:bg-red-50"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedDoc && <DocDetailModal doc={selectedDoc} onClose={() => setSelectedDoc(null)} />}
    </div>
  );
}
