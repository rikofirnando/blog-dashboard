"use client";

import { Button } from "@/components/ui/button";
import { mediaSize } from "@/lib/dashboard-format";
import { useDashboardEnglish } from "../language";

export function FileQueue({ id, label, help, accept, files, disabled, onChange, validate, result }: {
  validate: (file: File) => string | undefined; result?: boolean;
  id: string; label: string; help: string; accept: string; files: File[]; disabled: boolean; onChange: (files: File[]) => void;
}) {
  const en = useDashboardEnglish();
  const steps = en ? ["Upload", "Review", "Result"] : ["Unggah", "Periksa", "Hasil"];
  const step = files.length ? 1 : result ? 2 : 0;

  function add(incoming: FileList | null) {
    if (disabled || !incoming?.length) return;
    const unique = new Map([...files, ...Array.from(incoming)].map((file) =>
      [JSON.stringify([file.name, file.size, file.lastModified]), file]));
    onChange([...unique.values()]);
  }

  return <div className="space-y-3">
    <ol className="flex flex-wrap gap-2 text-sm">
      {steps.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined}
        className="rounded-control px-2 py-1 text-muted aria-[current=step]:bg-ui-surface-2 aria-[current=step]:font-semibold aria-[current=step]:text-accent">
        {index + 1}. {label}
      </li>)}
    </ol>
    <div className="space-y-2 rounded-panel border border-dashed border-ui-border-input bg-ui-surface-2 p-4"
    onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
    onDrop={(event) => {
      event.preventDefault();
      add(event.dataTransfer.files);
    }}>
    <label className="block font-semibold" htmlFor={id}>{label}</label>
    <p id={id + "-help"} className="text-sm text-muted">{help} Pilih atau seret file ke sini.</p>
    <input id={id} aria-describedby={id + "-help"} className="block w-full rounded-lg border border-rule bg-card px-3 py-2 text-sm focus-visible:outline-focus file:mr-3 file:rounded-md file:border-0 file:bg-ui-surface-2 file:px-3 file:py-1 file:font-medium file:text-ink" type="file" multiple accept={accept}
      disabled={disabled} onChange={(event) => {
        add(event.currentTarget.files);
        event.currentTarget.value = "";
      }} />
    </div>
    {!!files.length && <ul aria-label="Antrean file" className="max-h-52 divide-y divide-rule overflow-y-auto rounded-lg border border-rule bg-card">
      {files.map((file, index) => {
        const error = validate(file);
        return <li key={`${file.name}-${file.lastModified}-${index}`} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm">
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p>{file.name}</p>
            <p className="text-xs tabular-nums text-muted">{mediaSize(file.size)}</p>
            {error && <p className="text-sm text-ui-danger">{error}</p>}
          </div>
          <Button variant="ghost" className="min-h-11 min-w-11 px-1" disabled={disabled}
            aria-label={`Hapus ${file.name} dari antrean`} onClick={() => onChange(files.filter((_, position) => position !== index))}>×</Button>
        </li>;
      })}
    </ul>}
  </div>;
}
