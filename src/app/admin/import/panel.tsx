"use client";

import { FileBox, FileCode, FileUp, Trash2 } from "lucide-react";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "tus-js-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { uploadLimit } from "@/lib/media-input";
import { isNotionArchive, notionFileAccept, notionFileName, notionFilesLimit, notionPageLimit, notionReport } from "@/lib/notion-input";
import { markdownImportResult } from "@/lib/markdown-input";
import { StatusBadge } from "../status-badge";
import { DeleteActions, RowAction, SelectAll, TableHeading } from "../data-controls";
import { useConfirmDelete } from "../confirm-delete";
import { useUndoDelete } from "../undo-delete";
import { dateLabel, request } from "../client";
import { CollectionTable } from "../ui/list";
import { Action } from "../ui/controls";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { FileQueue } from "./file-queue";
import { MarkdownPanel } from "./markdown-panel";

const endpoint = "/api/admin/import/notion";
type Counts = Record<"notion" | "markdown", { total: number; removable: number }>;
type Job = { id: string; source: "notion" | "markdown"; names: string[]; status: string; progress: number; createdAt: string; retained: boolean; report: unknown };
const active = (job: Job) => job.status === "queued" || job.status === "running";
const statuses: Record<string, string> = { queued: "Dalam antrean", running: "Sedang diproses", completed: "Selesai", failed: "Gagal" };
const errors: Record<string, string> = {
  ZIP_UNSAFE_ENTRY: "Arsip berisi entri dengan jalur atau jenis file yang tidak diizinkan.",
  ZIP_NESTING_LIMIT: "ZIP bersarang melebihi dua tingkat.",
  ZIP_ENTRY_LIMIT: "Arsip melebihi 5.000 entri.",
  ZIP_SIZE_LIMIT: "Berkas hasil ekstraksi melebihi 1 GB.",
  ZIP_RATIO_LIMIT: "Rasio kompresi entri melebihi 100×.",
  ZIP_DUPLICATE_PATH: "Beberapa bagian ZIP memakai nama yang sama untuk file berbeda.",
  ZIP_INVALID: "Arsip tidak dapat dibaca sebagai ZIP.",
  NOTION_NO_ARTICLES: "Tidak ada halaman Markdown atau HTML yang dapat diimpor.",
  NOTION_IMPORT_ACCOUNT_UNAVAILABLE: "Akun pengimpor sudah tidak tersedia.",
  FORBIDDEN: "Akun sudah tidak memiliki izin impor.",
};

function notionFileIssue(file: File) {
  if (!notionFileName.safeParse(file.name).success) return "Format file tidak didukung.";
  if (!file.size || file.size > (isNotionArchive(file.name) ? uploadLimit : notionPageLimit)) {
    return "File kosong atau melampaui batas ukuran.";
  }
}

function uploadPart(file: File, onProgress: (bytes: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: endpoint + "/uploads",
      chunkSize: 5_000_000,
      retryDelays: [0, 1000, 3000, 5000],
      metadata: { filename: file.name },
      onError: reject,
      onProgress,
      onSuccess() {
        const id = upload.url && new URL(upload.url, window.location.origin).pathname.split("/").at(-1);
        if (id) resolve(id);
        else reject(new Error("ID unggahan tidak tersedia."));
      },
    });
    upload.findPreviousUploads().then((previous) => {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    }, () => upload.start());
  });
}

export function ImportPanel({ initial, counts }: { initial: Job[]; counts: Counts }) {
  const [source, setSource] = useState<"notion" | "markdown">("notion");
  const current = useRef(source);
  function select(value: typeof source) {
    current.current = value;
    setSource(value);
  }
  const notionSelected = useCallback(() => current.current === "notion", []);
  const markdownSelected = useCallback(() => current.current === "markdown", []);
  return <>
    <SegmentedTabs data-tour="import-tabs" group="import-source" label="Sumber impor" value={source} items={[
      { id: "notion", label: "Notion", icon: FileBox, onSelect: () => select("notion") },
      { id: "markdown", label: "Markdown / Obsidian", icon: FileCode, onSelect: () => select("markdown") },
    ]} />
    <TabPanel group="import-source" value={source}>
      <NotionPanel counts={counts} initial={initial} isSelected={notionSelected} source={source}>
        <MarkdownPanel isSelected={markdownSelected} />
      </NotionPanel>
    </TabPanel>
  </>;
}

function singleDraft(job: Job) {
  const report = notionReport.safeParse(job.report);
  if (job.status === "completed" && report.success && report.data.created.length === 1 && !report.data.failedFiles.length) {
    return "/admin/posts/" + report.data.created[0].id + "?import=" + job.id;
  }
}

function NotionPanel({ initial, isSelected, source, children, counts }: {
  initial: Job[]; counts: Counts; isSelected: () => boolean; source: Job["source"]; children: React.ReactNode;
}) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [locallyCreated, setLocallyCreated] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const removal = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const queued = useRef(new Set<string>());
  const attempt = useRef("");
  const [combine, setCombine] = useState(false);
  const [uploadFailures, setUploadFailures] = useState<{ file: File; reason: string }[]>([]);
  const archiveCount = files.filter(({ name }) => isNotionArchive(name)).length;
  const serverNotion = initial.filter((job) => job.source === "notion");
  const latestNotion = new Map(serverNotion.map((job) => [job.id, job]));
  for (const job of jobs) {
    if (latestNotion.has(job.id) || locallyCreated.includes(job.id)) latestNotion.set(job.id, job);
  }
  const activeIds = [...latestNotion.values()].filter(active).map((job) => job.id).join(",");

  useEffect(() => {
    if (!activeIds) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const changed = await Promise.all(activeIds.split(",").map((id) => request<Job>(endpoint + "/" + id)));
        if (stopped) return;
        setJobs((current) => [...new Map([...current, ...changed].map((job) => [job.id, job])).values()]);
        if (changed.some((job) => !active(job))) router.refresh();
        for (const job of changed) {
          if (active(job) || !queued.current.delete(job.id)) continue;
          const link = singleDraft(job);
          if (link && isSelected()) router.push(link);
        }
      } catch {
        if (!stopped) setMessage("Status impor belum dapat diperbarui. Mencoba lagi.");
      } finally {
        if (!stopped) timer = setTimeout(poll, 1000);
      }
    }
    timer = setTimeout(poll, 700);
    return () => { stopped = true; clearTimeout(timer); };
  }, [activeIds, isSelected, router]);

  async function submit(reimportId?: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    if (!reimportId) setUploadFailures([]);
    const failed: typeof uploadFailures = [];
    try {
      const jobId = reimportId ? globalThis.crypto.randomUUID() : attempt.current ||= globalThis.crypto.randomUUID();
      const uploads: string[] = [];
      const multipart = combine && archiveCount > 1;
      const separateArchives = !multipart && files.length > 1;
      if (!reimportId) {
        if (!files.length || files.length > notionFilesLimit) throw new Error(`Pilih hingga ${notionFilesLimit} file.`);
        const valid = files.filter((file) => {
          const reason = notionFileIssue(file);
          if (reason) { failed.push({ file, reason }); return false; }
          return true;
        });
        if (multipart && failed.some(({ file }) => isNotionArchive(file.name))) {
          throw new Error("Pilih ulang bagian ZIP yang gagal sebelum mengimpor.");
        }
        if (!valid.length) throw new Error("Pilih setidaknya satu file yang dapat diimpor.");
        const total = valid.reduce((sum, file) => sum + file.size, 0);
        let sent = 0;
        setProgress(0);
        for (const file of valid) {
          try {
            uploads.push(await uploadPart(file, (value) => setProgress(Math.floor((sent + value) * 100 / total))));
          } catch {
            failed.push({ file, reason: "Unggahan gagal. Coba lagi." });
            if (multipart && isNotionArchive(file.name)) throw new Error("Unggah salah satu bagian ZIP gagal. Ulangi impor untuk melanjutkan.");
          } finally { sent += file.size; }
        }
        if (!uploads.length) throw new Error("Unggah semua file gagal. Coba lagi untuk melanjutkan.");
      }
      const job = await request<Job>(endpoint, "POST", reimportId ? { jobId, reimportId } : { jobId, uploads, separateArchives });
      if (reimportId || files.length === 1) {
        if (active(job)) queued.current.add(job.id);
        const link = singleDraft(job);
        if (link && isSelected()) router.push(link);
      }
      setLocallyCreated((current) => [...new Set([...current, job.id])]);
      setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)]);
      if (!reimportId) {
        attempt.current = "";
        setFiles(failed.map(({ file }) => file));
        setCombine(false);
      }
    } catch (error) {
      setMessage(error instanceof Error && /^(?:Pilih |Unggah |Permintaan |Anda |Periksa |Sesi )/.test(error.message)
        ? error.message : "Unggah atau antrekan impor gagal. Coba lagi untuk melanjutkan.");
    } finally {
      if (!reimportId) setUploadFailures(failed);
      setBusy(false);
      setProgress(null);
    }
  }

  const serverJobs = initial.filter((job) => job.source === source);
  const baseJobs = source === "notion"
    ? [...latestNotion.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : serverJobs;
  const history = baseJobs.filter(({ id }) => !hidden.includes(id));
  const removable = history.filter((job) => !active(job)).map(({ id }) => id);
  const checked = removable.filter((id) => selected.includes(id));
  const locked = deleting || removal.waiting;
  const serverById = new Map(serverJobs.map((job) => [job.id, job]));
  const newJobs = baseJobs.filter((job) => !serverById.has(job.id));
  const hiddenCount = baseJobs.filter(({ id }) => hidden.includes(id)).length;
  const total = Math.max(0, counts[source].total + newJobs.length - hiddenCount);
  const newlyRemovable = baseJobs.filter((job) => !active(job) && (!serverById.has(job.id) || active(serverById.get(job.id)!))).length;
  const removableTotal = Math.max(0, counts[source].removable + newlyRemovable - hiddenCount);
  function remove(ids: string[], all = false) {
    if (locked || (!all && !ids.length)) return;
    setHistoryError("");
    const through = new Date().toISOString();
    setHidden((current) => [...current, ...ids]);
    removal.queue("Riwayat impor akan dihapus.", () => {
      setDeleting(true);
      void request("/api/admin/import/history", "PATCH", all ? { source, through } : { ids }).then(() => {
        setJobs((current) => current.filter((job) => !ids.includes(job.id)));
        setLocallyCreated((current) => current.filter((id) => !ids.includes(id)));
        setSelected((current) => current.filter((id) => !ids.includes(id)));
        router.refresh();
      }).catch(() => {
        setHidden((current) => current.filter((id) => !ids.includes(id)));
        setHistoryError("Riwayat belum dapat dihapus. Muat ulang halaman dan coba lagi.");
      }).finally(() => setDeleting(false));
    }, () => setHidden((current) => current.filter((id) => !ids.includes(id))));
  }

  return <>
    <div hidden={source !== "notion"}><Card>
      <form data-tour="import-upload" aria-label="Unggah ekspor Notion" className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <FileQueue id="notion-archives" label="File ekspor Notion" help="Format ZIP, Markdown, dan HTML. Maksimal 95 MB per ZIP dan 1 MB per halaman."
          accept={notionFileAccept} files={files} disabled={busy} validate={notionFileIssue}
          result={history.some(job => locallyCreated.includes(job.id) && !active(job))} onChange={(next) => {
            attempt.current = "";
            setMessage("");
            setFiles(next);
            if (next.filter(({ name }) => isNotionArchive(name)).length < 2) setCombine(false);
          }} />
        {archiveCount > 1 && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-accent" checked={combine} disabled={busy} onChange={(event) => {
            attempt.current = "";
            setCombine(event.target.checked);
          }} /> ZIP merupakan bagian dari satu ekspor
        </label>}
        <Action type="submit" loading={busy} disabled={!files.length} className="whitespace-nowrap">
          <FileUp size={16} aria-hidden="true" />Impor Semua ({files.length} file)
        </Action>
        {progress !== null && <div className="flex items-center gap-3 text-sm">
          <progress aria-label="Progres unggahan" className="accent-accent" value={progress} max={100} /> {progress}%
        </div>}
        {message && <p role="alert" className="text-sm">{message}</p>}
        {!!uploadFailures.length && <details>
          <summary className="cursor-pointer font-semibold">Unggahan gagal atau dilewati ({uploadFailures.length})</summary>
          <ul className="list-inside list-disc text-sm">{uploadFailures.map(({ file, reason }, index) =>
            <li key={index}>{file.name} · {reason}</li>)}</ul>
        </details>}
      </form>
    </Card></div>
    <div hidden={source !== "markdown"} className="space-y-4">{children}</div>
    <section data-tour="import-history" className="space-y-4" aria-label="Riwayat impor">
      {confirmation}{removal.toast}
      <h2 className="font-display text-xl font-semibold">Riwayat impor</h2>
      <p className="text-sm text-muted">Menghapus riwayat tidak menghapus artikel yang sudah diimpor.</p>
      {historyError && <p role="alert" className="text-[var(--color-danger)]">{historyError}</p>}
      <div className="flex flex-wrap items-center gap-2.5">
        <DeleteActions count={checked.length} disabled={locked} empty={!removableTotal} permanent showDeleteAll deleteAllTestId="import-history-delete-all-button"
          buttonClassName="h-10 rounded-lg bg-card px-3.5 whitespace-nowrap duration-150 enabled:hover:bg-ui-danger-bg enabled:active:bg-ui-danger-bg"
          total={removableTotal} itemLabel="riwayat impor selesai atau gagal" onSelected={() => remove(checked)}
          onAll={() => remove(removable, true)} />
        <span className="ml-auto rounded-full border border-rule bg-card px-3 py-1 text-sm tabular-nums text-muted">{total} riwayat</span>
      </div>
      {source === "markdown" && message && <p role="alert">{message}</p>}
      <CollectionTable label="Riwayat impor" scrollOnMobile><thead><tr>
        <th scope="col" className="w-11 text-center"><SelectAll label="Pilih semua riwayat" disabled={locked || !removable.length}
          checked={removable.length > 0 && checked.length === removable.length} partial={checked.length > 0}
          onChange={() => setSelected((current) => checked.length === removable.length
            ? current.filter((id) => !removable.includes(id)) : [...new Set([...current, ...removable])])} /></th>
        <TableHeading center icon="history">Waktu</TableHeading><TableHeading center icon="folder">Sumber</TableHeading>
        <TableHeading center icon="articles">File</TableHeading><TableHeading center icon="check">Berhasil</TableHeading>
        <TableHeading center icon="close">Gagal</TableHeading><TableHeading center icon="filter">Status</TableHeading><TableHeading center icon="options">Aksi</TableHeading>
      </tr></thead><tbody>
      {!history.length && <tr><td colSpan={8} className="text-muted">Belum ada impor.</td></tr>}
      {history.map((job) => {
        const notion = notionReport.safeParse(job.report).data;
        const markdown = markdownImportResult.safeParse(job.report).data;
        const data = job.report as { failed?: number };
        const good = job.source === "notion" ? notion?.created.length ?? 0 : markdown?.created.length ?? 0;
        const failed = job.source === "notion" ? Math.max(notion?.failedFiles.length ?? 0, job.status === "failed" ? job.names.length || 1 : 0) : data?.failed ?? 0;
        const fileNames = job.names.join(", ") || "-";
        return <tr key={job.id} className="transition-colors motion-reduce:transition-none">
          <td className="text-center"><input type="checkbox" className="size-4 accent-accent" aria-label={`Pilih riwayat ${job.names.join(", ") || dateLabel(job.createdAt)}`}
            checked={checked.includes(job.id)} disabled={locked || active(job)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, job.id] : selected.filter((id) => id !== job.id))} /></td>
          <td data-label="Waktu (WIB)" className="whitespace-nowrap text-center tabular-nums"><time dateTime={job.createdAt}>{dateLabel(job.createdAt)}</time></td>
          <td data-label="Sumber" className="text-left">{job.source === "notion" ? "Notion" : "Markdown / Obsidian"}</td>
          <td data-label="File" className="max-w-[320px] truncate text-left" title={fileNames}>{fileNames}</td>
          <td data-label="Berhasil" className="text-center tabular-nums">{good}</td><td data-label="Gagal" className="text-center tabular-nums">{failed}</td>
          <td data-label="Status" className="whitespace-nowrap text-center"><StatusBadge tone={job.status === "failed" ? "red" : active(job) ? "amber" : failed ? "amber" : "green"}>{statuses[job.status]}</StatusBadge></td>
          <td className="whitespace-nowrap text-center"><RowAction icon={Trash2} label="Hapus riwayat" disabled={locked || active(job)} onClick={() => confirmDelete({
            description: `Hapus riwayat impor ${job.names.join(", ") || dateLabel(job.createdAt)}?`, onConfirm: () => remove([job.id]),
          })} /></td>
        </tr>;
      })}
      </tbody></CollectionTable>
      {history.filter((job) => job.source === "notion").map((job) => {
        const parsed = notionReport.safeParse(job.report);
        const report = parsed.success ? parsed.data : null;
        return <Card key={job.id} id={"impor-" + job.id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold" role="status">{statuses[job.status]}</p>
              <time className="text-sm text-muted" dateTime={job.createdAt}>{dateLabel(job.createdAt)}</time>
            </div>
            {job.retained && !active(job) && <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(job.id)}>Impor ulang</Button>}
          </div>
          {active(job) && <div className="flex items-center gap-3 text-sm">
            <progress aria-label="Progres pemrosesan" className="accent-accent" value={job.progress} max={100} /> {job.progress}%
          </div>}
          {report?.error && <p role="alert">{errors[report.error] ?? "Worker tidak dapat menyelesaikan impor."}</p>}
          {report && job.status === "completed" && <div className="space-y-2">
            <h3 className="font-semibold">Artikel dibuat ({report.created.length})</h3>
            <ul className="list-inside list-disc text-sm">
              {report.created.map(({ id, title }) => <li key={id}><Link href={"/admin/posts/" + id + "?import=" + job.id} className="text-accent underline">{title}</Link></li>)}
            </ul>
          </div>}
          {!!report?.failedFiles.length && <details>
            <summary className="cursor-pointer font-semibold">File gagal atau dilewati ({report.failedFiles.length})</summary>
            <ul className="list-inside list-disc break-words text-sm">{report.failedFiles.map(({ file, message }, index) =>
              <li key={index}>{file} · {errors[message] ?? message}</li>)}</ul>
          </details>}
          {!!report?.failedAssets.length && <details>
            <summary className="cursor-pointer font-semibold">Aset gagal ({report.failedAssets.length})</summary>
            <ul className="list-inside list-disc break-all text-sm">{report.failedAssets.map(({ file, message }) =>
              <li key={file}>{file} - {message}</li>)}</ul>
          </details>}
          {!!report?.warnings.length && <details>
            <summary className="cursor-pointer font-semibold">Peringatan ({report.warnings.length})</summary>
            <ul className="list-inside list-disc break-all text-sm">{report.warnings.map(({ file, line, message }, index) =>
              <li key={index}>{file}{line ? " (baris " + line + ")" : ""} - {message}</li>)}</ul>
          </details>}
        </Card>;
      })}
    </section>
  </>;
}
