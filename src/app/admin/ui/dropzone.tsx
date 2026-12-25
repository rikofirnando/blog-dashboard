"use client";

import { UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { mediaSize } from "@/lib/dashboard-format";
import { useDashboardEnglish } from "../language";
import { Action } from "./controls";

type Entry = { id: number; file: File; progress: number; state: "invalid" | "failed" | "loading" | "done" };
export function Dropzone({ accept, maxBytes, upload, testId, single, disabled }: {
  accept: string; maxBytes: number; testId: string; single?: boolean; disabled?: boolean;
  upload: (file: File, progress: (percentage: number) => void) => Promise<unknown>;
}) {
  const en = useDashboardEnglish();
  const [entries, setEntries] = useState<Entry[]>([]);
  const next = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  async function send({ file, id }: Entry) {
    function update(state: Entry["state"], progress: number) {
      setEntries(list => list.map(entry => entry.id === id ? { ...entry, progress, state } : entry));
    }
    update("loading", 0);
    try {
      await upload(file, value => update("loading", value));
      update("done", 100);
    } catch { update("failed", 0); }
  }
  function add(files: FileList) {
    if (disabled || (single && files.length !== 1)) return;
    const types = accept.toLowerCase().split(",").map(value => value.trim()).filter(Boolean);
    for (const file of files) {
      const valid = file.size > 0 && file.size <= maxBytes && types.some(type => {
        if (type.startsWith(".")) return file.name.toLowerCase().endsWith(type);
        return type.endsWith("/*") ? file.type.startsWith(type.slice(0, -1)) : file.type === type;
      });
      const entry: Entry = { id: next.current++, file, state: valid ? "loading" : "invalid", progress: 0 };
      setEntries(list => single ? [entry] : [...list, entry]);
      if (valid) void send(entry);
    }
  }
  return <div className="space-y-2">
    <input ref={input} type="file" multiple={!single} disabled={disabled} hidden accept={accept} data-testid={testId + "-input"}
      onChange={event => { if (event.target.files) add(event.target.files); event.target.value = ""; }} />
    <button type="button" disabled={disabled} className="grid w-full justify-items-center gap-2 rounded-panel border border-dashed border-ui-border-input p-6 hover:bg-ui-surface-2 disabled:opacity-60"
      data-testid={testId + "-button"} onClick={() => input.current?.click()} onDragOver={event => event.preventDefault()}
      onDrop={event => { event.preventDefault(); add(event.dataTransfer.files); }}>
      <UploadCloud aria-hidden />{single ? (en ? "Choose or drop one file" : "Pilih atau seret satu file") : (en ? "Choose or drop files" : "Pilih atau seret berkas")}
      <span className="break-all text-xs text-muted">{accept} · {en ? "Up to" : "Maksimal"} {mediaSize(maxBytes)}</span>
    </button>
    <ul aria-live="polite">{entries.map(entry => <li key={entry.id} className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 break-all">{entry.file.name}</span>
      {entry.state === "loading" && <progress max={100} value={entry.progress} aria-label={entry.file.name} />}
      {entry.state === "done" && (en ? "Uploaded" : "Terunggah")}
      {entry.state === "invalid" && (en ? "Check file size and type." : "Periksa ukuran dan jenis berkas.")}
      {entry.state === "failed" && <><span>{en ? "Upload failed." : "Gagal mengunggah."}</span>
        <Action variant="secondary" disabled={disabled} onClick={() => void send(entry)}>{en ? "Try again" : "Coba lagi"}</Action></>}
    </li>)}</ul>
  </div>;
}
