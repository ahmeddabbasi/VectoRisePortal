"use client";

import { useEffect, useState } from "react";
import { api, downloadAuthedFile } from "@/lib/api";
import { formatPkt } from "@/lib/time";

type Kind = "instruction" | "submission";

function fileIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".docx")) return "DOCX";
  return "DOC";
}

export function TaskDocuments({
  taskId,
  uploadKinds = [],
}: {
  taskId: number;
  uploadKinds?: Kind[];
}) {
  const [docs, setDocs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const instructions = docs.filter((doc) => doc.kind === "instruction");
  const submissions = docs.filter((doc) => doc.kind !== "instruction");

  function load() {
    api.taskDocuments(taskId).then(setDocs).catch(() => setDocs([]));
  }

  useEffect(() => {
    load();
  }, [taskId]);

  async function upload(kind: Kind, file: File) {
    setError(null);
    setProgress(0);
    try {
      const saved = await api.uploadTaskFile(taskId, file, kind, setProgress, uploadKinds.includes("instruction") && uploadKinds.includes("submission"));
      setDocs((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
      load();
    } catch (err: any) {
      setError(err.message || "Upload failed");
    } finally {
      setProgress(null);
    }
  }

  async function remove(doc: any) {
    setError(null);
    try {
      await api.deleteTaskDocument(taskId, doc.id);
      setDocs((rows) => rows.filter((row) => row.id !== doc.id));
    } catch (err: any) {
      setError(err.message || "Could not remove that file");
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <FileGroup title="Instructions" rows={instructions} kind="instruction" enabled={uploadKinds.includes("instruction")} progress={progress} onUpload={upload} onRemove={remove} />
      <FileGroup title="Supporting documents" rows={submissions} kind="submission" enabled={uploadKinds.includes("submission")} progress={progress} onUpload={upload} onRemove={remove} hint="Add a PDF, DOC, DOCX, JPG, or PNG." />
      {error ? <p className="text-sm text-red-600 md:col-span-2">{error}</p> : null}
    </div>
  );
}

function FileGroup({
  title,
  rows,
  kind,
  enabled,
  progress,
  onUpload,
  onRemove,
  hint,
}: {
  title: string;
  rows: any[];
  kind: Kind;
  enabled: boolean;
  progress: number | null;
  onUpload: (kind: Kind, file: File) => void;
  onRemove: (doc: any) => void;
  hint?: string;
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {hint && enabled ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {enabled ? (
        <label
          className="block rounded-xl border border-dashed border-[#0f7ef5]/40 p-4 text-sm"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            Array.from(event.dataTransfer.files || []).forEach((file) => onUpload(kind, file));
          }}
        >
          Drop a PDF, DOC, DOCX, or photo here, or choose a file. 10 MB maximum.
          <input
            className="mt-2 block w-full text-sm"
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp,application/pdf"
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = "";
              files.forEach((file) => onUpload(kind, file));
            }}
          />
          {progress != null ? <span className="mt-2 block text-xs text-muted-foreground">Uploading {progress}%</span> : null}
        </label>
      ) : null}
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No files yet.</p> : null}
      {rows.map((doc) => (
        <article key={doc.id} className="rounded-xl border border-[#cfdce7] px-3 py-2 text-sm">
          <p className="font-medium"><span className="mr-2 rounded bg-[#e7f2fc] px-1.5 py-0.5 text-[10px] font-semibold">{fileIcon(doc.original_name)}</span>{doc.original_name}</p>
          <p className="text-xs text-muted-foreground">{Math.max(1, Math.round((doc.size_bytes || 0) / 1024))} KB · {doc.uploaded_by_name || "Unknown"} · {formatPkt(doc.created_at)} PKT</p>
          <div className="mt-2 flex gap-3">
            <button type="button" className="text-brand" onClick={() => downloadAuthedFile(doc.download_path, doc.original_name)}>Download</button>
            {doc.can_delete ? <button type="button" className="text-red-600" onClick={() => onRemove(doc)}>Remove</button> : null}
          </div>
        </article>
      ))}
    </section>
  );
}

export function DocumentList({ rows }: { rows: any[] }) {
  const [error, setError] = useState<string | null>(null);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>;
  return (
    <div className="space-y-2">
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {rows.map((doc) => (
        <button
          key={doc.id}
          type="button"
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#cfdce7] px-4 py-3 text-left text-sm"
          onClick={() => downloadAuthedFile(doc.download_path, doc.original_name).catch(() => setError("Could not download that file"))}
        >
          <span>
            <span className="block font-medium">{doc.original_name}</span>
            <span className="text-muted-foreground">{doc.employee_name} · {doc.task_title}</span>
          </span>
          <span className="text-brand">Download</span>
        </button>
      ))}
    </div>
  );
}
