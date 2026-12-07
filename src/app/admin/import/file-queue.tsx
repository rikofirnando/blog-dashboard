"use client";

import { Button } from "@/components/ui/button";
import { field } from "../client";

export function FileQueue({ id, label, help, accept, files, disabled, onChange }: {
  id: string; label: string; help: string; accept: string; files: File[]; disabled: boolean; onChange: (files: File[]) => void;
}) {
  function add(incoming: FileList | null) {
    if (disabled || !incoming?.length) return;
    const unique = new Map([...files, ...Array.from(incoming)].map((file) =>
      [JSON.stringify([file.name, file.size, file.lastModified]), file]));
    onChange([...unique.values()]);
  }

  return <div className="space-y-2 rounded-lg border border-dashed border-rule bg-paper p-4"
    onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
    onDrop={(event) => {
      event.preventDefault();
      add(event.dataTransfer.files);
    }}>
    <label className="block font-semibold" htmlFor={id}>{label}</label>
    <p id={id + "-help"} className="text-sm text-muted">{help} Pilih atau seret file ke sini.</p>
    <input id={id} aria-describedby={id + "-help"} className={field} type="file" multiple accept={accept}
      disabled={disabled} onChange={(event) => {
        add(event.currentTarget.files);
        event.currentTarget.value = "";
      }} />
    {!!files.length && <ul aria-label="Antrean file" className="max-h-52 divide-y divide-rule overflow-y-auto rounded-lg border border-rule bg-card">
      {files.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center gap-3 px-3 py-1.5 text-sm">
        <span className="min-w-0 flex-1 break-words">{file.name}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted">{file.size < 1000
          ? `${file.size} B` : file.size < 1_000_000 ? `${(file.size / 1000).toFixed(1)} kB` : `${(file.size / 1_000_000).toFixed(1)} MB`}</span>
        <Button variant="ghost" className="min-h-8 min-w-8 px-1" disabled={disabled}
          aria-label={`Hapus ${file.name} dari antrean`} onClick={() => onChange(files.filter((_, position) => position !== index))}>×</Button>
      </li>)}
    </ul>}
  </div>;
}
