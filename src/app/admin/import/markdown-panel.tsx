"use client";

import { FileUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Action } from "../ui/controls";
import { Card } from "@/components/ui/surface";
import { markdownFileAccept, markdownFileName, markdownLimits, type MarkdownImportResult } from "@/lib/markdown-input";
import { ApiError, request } from "../client";

import { FileQueue } from "./file-queue";

function markdownFileIssue(file: File) {
  if (!markdownFileName.test(file.name) || file.name.length > 255) return "Format atau nama file tidak didukung.";
  if (!file.size || file.size > markdownLimits.fileBytes) return "File kosong atau lebih dari 1 MB.";
}

export function MarkdownPanel({ isSelected }: { isSelected: () => boolean }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MarkdownImportResult>();
  const batch = useRef("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !files.length) return;
    setError("");
    const validFiles = files.every(file => !markdownFileIssue(file));
    if (!validFiles || files.length > markdownLimits.files || files.reduce((size, file) => size + file.size, 0) > markdownLimits.batchBytes) {
      setError("Pilih hingga 128 file .md, .markdown, atau .txt, maksimal 1 MB per file dan 40 MB total.");
      return;
    }

    setBusy(true);
    try {
      const data = await request<MarkdownImportResult>("/api/admin/import/markdown", "POST", {
        batchId: batch.current ||= crypto.randomUUID(),
        files: await Promise.all(files.map(async (file) => ({ name: file.name, source: await file.text() }))),
      });
      setResult(data);
      setFiles([]);
      batch.current = "";
      router.refresh();
      if (data.created.length === 1 && !data.warnings.length && isSelected()) router.push("/admin/posts/" + data.created[0].id);
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "MARKDOWN_INVALID") router.refresh();
      setError(reason instanceof ApiError && reason.code === "MARKDOWN_INVALID"
        ? "Isi Markdown tidak dapat diproses. Periksa file lalu coba lagi."
        : reason instanceof Error ? reason.message : "Impor Markdown gagal.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Card>
      <form data-tour="import-upload" aria-label="Unggah Markdown" className="space-y-4" onSubmit={submit}>
        <FileQueue id="markdown-files" label="File Markdown atau teks" help="Format .md, .markdown, dan .txt. Maksimal 1 MB per file dan 40 MB per batch."
          accept={markdownFileAccept} files={files} disabled={busy} validate={markdownFileIssue} result={!!result} onChange={(next) => {
            batch.current = "";
            setError("");
            setFiles(next);
          }} />
        <Action type="submit" loading={busy} disabled={!files.length} className="whitespace-nowrap">
          <FileUp size={16} aria-hidden="true" />Impor Semua ({files.length} file)
        </Action>
        {error && <p role="alert" className="text-sm">{error}</p>}
      </form>
    </Card>
    {result && <Card className="space-y-3" aria-label="Hasil impor Markdown">
      <h2 className="font-display text-xl font-semibold">Draf dibuat ({result.created.length})</h2>
      <ul className="list-inside list-disc text-sm">
        {result.created.map(({ id, title }) => <li key={id}><Link href={"/admin/posts/" + id} className="text-accent underline">{title}</Link></li>)}
      </ul>
      {!!result.warnings.length && <details>
        <summary className="cursor-pointer font-semibold">Peringatan ({result.warnings.length})</summary>
        <ul className="list-inside list-disc break-words text-sm">
          {result.warnings.map(({ file, message }, index) => <li key={index}>{file} · {message}</li>)}
        </ul>
      </details>}
    </Card>}
  </>;
}
