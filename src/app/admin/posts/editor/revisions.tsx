"use client";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboardEnglish } from "../../language";
import { SingleSelect } from "@/components/ui/single-select";
import type { JSONContent } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";
import { useConfirm } from "../../ui/confirm-dialog";
import { Modal } from "@/components/ui/dialog";
import { request } from "../../client";
import { documentStats, type Draft } from "./model";
import { lineDiff, type DiffRow } from "./revision-diff";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

type Revision = { id: string; version: number; title: string; contentJson: JSONContent; reason: string; createdAt: string };
const reasons: Record<string, string> = {
  add: "Add", update: "Edit", autosave: "Autosave", import: "Import", restore: "Restore", delete: "Delete",
  publish: "Publish", archive: "Archive", unpublish: "Unpublish", schedule: "Schedule",
};
const stamp = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", day: "2-digit", month: "long", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
function label(item: Revision) {
  const parts = Object.fromEntries(stamp.formatToParts(new Date(item.createdAt)).map(({ type, value }) => [type, value]));
  const reason = item.version === 1 && item.reason === "update" ? "Add" : reasons[item.reason] ?? item.reason;
  return `v${item.version} · ${parts.day} ${parts.month} ${parts.year} ${parts.hour}:${parts.minute}:${parts.second} · ${reason}`;
}

function lines(item?: Pick<Revision, "title" | "contentJson">) {
  if (!item) return [];
  const text = documentStats(item.contentJson).lined;
  return [item.title, ...(text ? text.split("\n") : [])];
}

function DiffCell({ side, row, text }: { side: "before" | "after"; row: DiffRow; text: string[] }) {
  const index = row[side];
  const color = index === undefined ? ""
    : row.kind === "modified" ? "bg-amber-400/20"
      : row.kind === "removed" ? "bg-red-500/15 line-through"
        : row.kind === "added" ? "bg-emerald-500/15" : "";
  return <td className={"align-top " + color}>
    {index !== undefined && <div className="grid grid-cols-[2.5rem_minmax(0,1fr)]">
      <span className="border-r border-rule px-1.5 py-1 text-right text-muted">{index + 1}</span>
      <span className="whitespace-pre-wrap break-words px-2 py-1">{text[index]}</span>
    </div>}
  </td>;
}

export function Revisions({ id, draft, busy, close, restore }: {
  id: string; draft: Draft; busy: boolean; close: () => void; restore: (revision: string) => Promise<void>;
}) {
  const en = useDashboardEnglish();
  const [restoring, setRestoring] = useState(false);
  const { ask, dialog } = useConfirm();
  const [items, setItems] = useState<Revision[]>([]);
  const [choice, setChoice] = useState<string>();
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const latest = items[0];
  const unsaved = latest && (latest.title !== draft.title || documentStats(latest.contentJson).lined !== documentStats(draft.contentJson).lined);
  const selectedChoice = choice ?? (unsaved ? "current" : latest?.id);
  const index = items.findIndex((item) => item.id === selectedChoice);
  const selected = items[index];
  const previous = index === -1 ? latest : items[index + 1];
  const changed = selected ?? draft;
  const { original, updated, diff } = useMemo(() => {
    const original = lines(previous);
    const updated = lines(changed);
    return { original, updated, diff: lineDiff(original, updated) };
  }, [previous, changed]);

  useEffect(() => {
    let active = true;
    request<Revision[]>(`/api/admin/posts/${id}/revisions`).then((rows) => {
      if (active) { setItems(rows); setMore(rows.length === 100 && rows.at(-1)?.version !== 1); }
    }).catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [id]);

  async function loadOlder() {
    const last = items.at(-1);
    if (!last) return;
    setLoadingOlder(true);
    setError("");
    try {
      const rows = await request<Revision[]>(`/api/admin/posts/${id}/revisions?before=${last.version}`);
      setItems((current) => [...current, ...rows]);
      setMore(rows.length === 100 && rows.at(-1)?.version !== 1);
    } catch (reason) { setError((reason as Error).message); }
    finally { setLoadingOlder(false); }
  }

  async function restoreSelected() {
    if (!selected || busy || restoring) return;
    if (!(await ask({
      testId: "editor-restore-revision-dialog",
      title: "Pulihkan revisi ini?",
      description: "Judul dan isi draf saat ini akan diganti dengan judul dan isi dari revisi yang dipilih.",
      variant: "primary",
      confirmLabel: "Pulihkan revisi",
    }))) return;
    setRestoring(true);
    try { await restore(selected.id); }
    finally { setRestoring(false); }
  }

  return <>{dialog}<Modal framed title="Riwayat revisi" description="Bandingkan revisi dengan versi sebelumnya atau draf yang sedang terbuka."
    open onOpenChange={(open) => { if (!open) close(); }}>
    <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-6">
      {error && <p role="alert">{error}</p>}
      {items.length ? <div className="space-y-4">
        <label className="grid gap-2">Pilih revisi<SingleSelect value={selectedChoice} className="mt-1 block min-w-0"
          onValueChange={nextValue => setChoice(nextValue)}>
          <option value="current">Draf saat ini</option>
          {items.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
        </SingleSelect></label>
        {more && <ToolbarControl label="Muat revisi sebelumnya" variant="outline" disabled={loadingOlder}
          onClick={() => void loadOlder()}><ToolbarIcon name="history" /></ToolbarControl>}
        <p className="text-sm text-muted">{diff.added} baris ditambahkan · {diff.removed} baris dihapus</p>
        <div className="max-h-80 overflow-auto rounded-lg border border-rule">
          <table className="w-full table-fixed border-collapse font-mono text-sm">
            <thead className="sticky top-0 bg-card text-left font-sans">
              <tr><th className="border-b border-r border-rule p-2">Original text{previous && <small className="ml-2 text-muted">v{previous.version}</small>}</th>
                <th className="border-b border-rule p-2">Changed text{selected && <small className="ml-2 text-muted">v{selected.version}</small>}</th></tr>
            </thead>
            <tbody className="[&_td:first-child]:border-r [&_td]:border-b [&_td]:border-rule">
              {diff.rows.map((row, index) => <tr key={index}>
                <DiffCell side="before" row={row} text={original} /><DiffCell side="after" row={row} text={updated} />
              </tr>)}
            </tbody>
          </table>
        </div>
      </div> : !error && <p className="text-muted">Belum ada revisi yang ditampilkan.</p>}
    </div>
    {selected && <div className="flex shrink-0 items-center justify-end gap-3 border-t border-rule px-4 py-3 sm:px-6">
      <Button variant="outline" data-testid="revisions-restore-button" disabled={busy || restoring} aria-busy={restoring}
        className="h-9 min-h-0 whitespace-nowrap rounded-lg border-accent px-4 font-medium text-accent hover:bg-paper"
        onClick={() => void restoreSelected()}>
        {restoring ? <LoaderCircle size={16} aria-hidden="true" className="motion-safe:animate-spin" />
          : <RotateCcw size={16} aria-hidden="true" />}
        {en ? "Restore Revision" : "Pulihkan Revisi"}
      </Button>
    </div>}
  </Modal></>;
}
