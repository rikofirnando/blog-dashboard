"use client";

import { Ban, Check, CircleCheck, Clock, Eye, EyeOff, MessageSquare, MessageSquareCheck, Settings, ShieldAlert, Trash2, X, type LucideIcon } from "lucide-react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { ApiError, dateLabel, field, request } from "../client";
import { useDashboardEnglish } from "../language";
import { Modal } from "@/components/ui/dialog";
import { StatusBadge } from "../status-badge";
import { compactRowActionClass, dangerRowActionClass, RowAction, SelectAll, TableHeading } from "../data-controls";


const states: Record<string, string> = {
  pending: "Menunggu", approved: "Disetujui", hidden: "Disembunyikan", rejected: "Ditolak", spam: "Spam",
};
const statusIcons: Readonly<Partial<Record<string, LucideIcon>>> = {
  all: MessageSquare, pending: Clock, approved: CircleCheck, hidden: EyeOff, rejected: Ban, spam: ShieldAlert,
};
const operations = [
  ["Setujui", "approved", "check", (status: string) => status !== "approved" && status !== "hidden"],
  ["Tolak", "rejected", "clear", (status: string) => status !== "rejected"],
  ["Tampilkan", "approved", "preview", (status: string) => status === "hidden"],
  ["Sembunyikan", "hidden", "archive", (status: string) => status === "approved"],
] as const;
import type { CommentSettings } from "@/lib/comment-settings";
import { useConfirmDelete } from "../confirm-delete";
import { ModerationSettings } from "./settings";
import { SearchBox } from "../ui/list";
import { CollectionTable } from "../ui/list";
import { LoadState } from "../ui/feedback";
import { SegmentedTabs, TabIcon, TabPanel } from "../ui/animated-tabs";

type Row = {
  id: string; title: string; permalink: string; name: string; email: string | null; body: string;
  createdAt: string; parentId: string | null; replies: number; status: string;
};

type ModerationData = {
  total: number; rows: Row[]; settings: CommentSettings; status: string; focus?: string; page: number; offset: number; hasNext: boolean;
};

export function ModerationPanel({ summary, ...data }: ModerationData & { summary: React.ReactNode }) {
  const en = useDashboardEnglish();
  const { status, page, focus } = data;
  const routeKey = `${status}-${page}-${focus ?? ""}`;
  const [mode, setMode] = useState({ routeKey, settingsOpen: false });
  const settingsOpen = mode.routeKey === routeKey && mode.settingsOpen;
  const showSettings = (open: boolean) => setMode({ routeKey, settingsOpen: open });

  return <>
    <div role="group" aria-label={en ? "Comments view" : "Tampilan komentar"} className="flex flex-wrap gap-2">
      <Button className="gap-1.5 whitespace-nowrap" aria-pressed={!settingsOpen} variant={settingsOpen ? "outline" : "default"} onClick={() => showSettings(false)}>
        <TabIcon icon={MessageSquareCheck} />
        {en ? "Moderation" : "Moderasi"}
      </Button>
      <Button className="gap-1.5 whitespace-nowrap" aria-pressed={settingsOpen} variant={settingsOpen ? "default" : "outline"} onClick={() => showSettings(true)}>
        <TabIcon icon={Settings} />
        {en ? "Settings" : "Pengaturan"}
      </Button>
    </div>
    <div hidden={settingsOpen} className="min-w-0 space-y-4">
      {summary}
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs group="comments-status" label={en ? "Comment status" : "Status komentar"} value={status}
          items={Object.entries({ all: "Semua", ...states }).map(([id, label]) => ({
            id, label, icon: statusIcons[id], href: "/admin/comments?status=" + id,
          }))} />
        {focus && <Button asChild variant="outline"><Link href="/admin/comments?status=all">Lihat semua komentar</Link></Button>}
      </div>
    </div>
    <ModerationContent key={routeKey} {...data} settingsOpen={settingsOpen} />
  </>;
}

function ModerationContent({ rows, settings, status, page, offset, hasNext, focus, total, settingsOpen }:
  ModerationData & { settingsOpen: boolean }) {
  const router = useRouter();
  const en = useDashboardEnglish();
  useEffect(() => {
    if (!focus) return;
    const row = document.getElementById("comment-" + focus);
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
  }, [focus]);
  const [detail, setDetail] = useState<Row>();
  const [reply, setReply] = useState<Row>();
  const [selected, select] = useState<string[]>([]);
  const [refreshing, startRefresh] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { confirmDelete, confirmation } = useConfirmDelete();
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const items = term ? rows.filter(({ name, email, body, title }) =>
    [name, email, body, title].some((value) => value?.toLowerCase().includes(term))
  ) : rows;
  const chosen = items.filter((row) => selected.includes(row.id));
  const locked = busy || refreshing;

  async function save(data: object) {
    setBusy(true);
    setError("");
    try {
      await request("/api/admin/comments", "PATCH", data);
      select([]);
      startRefresh(() => router.refresh());
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "COMMENT_COUNT_CHANGED") router.refresh();
      setError(cause instanceof ApiError && cause.code === "COMMENT_COUNT_CHANGED"
        ? (en ? "The comment count changed. Review the updated total and confirm again." : "Jumlah komentar berubah. Periksa total terbaru dan konfirmasi ulang.")
        : cause instanceof ApiError && cause.code === "COMMENT_CONTENT_REJECTED"
        ? "Komentar yang ditolak filter konten tidak dapat ditampilkan."
        : cause instanceof Error ? cause.message : "Tindakan gagal.");
      return false;
    } finally { setBusy(false); }
  }

  function remove(ids: string[]) {
    if (!ids.length) return;
    const row = rows.find(({ id }) => id === ids[0]);
    const label = ids.length === 1 && row ? `komentar dari ${row.name} pada “${row.title}”` : `${ids.length} komentar terpilih`;
    confirmDelete({ description: `Hapus ${label} beserta balasannya secara permanen?`, onConfirm: () => {
      void save({ action: "delete", ids });
    } });
  }

  function controls(target: Row[]) {
    return <>
      {operations.map(([label, newStatus, icon, allowed]) => {
        const ids = target.filter((row) => allowed(row.status)).map((row) => row.id);
        return <Button key={label} type="button" variant="outline" disabled={locked || !ids.length}
          onClick={() => void save({ action: "status", status: newStatus, ids })}><Icon name={icon} />{label}</Button>;
      })}
      <Button type="button" variant="destructive" data-testid="comments-delete-selected-button" disabled={locked || !target.length}
        onClick={() => remove(target.map((row) => row.id))}><Icon name="trash" />{en ? "Delete selected" : "Hapus terpilih"}</Button>
    </>;
  }

  return <>
    {confirmation}
    {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
    <section hidden={!settingsOpen}>
      <ModerationSettings settings={settings} disabled={locked} save={save} />
    </section>
    <section hidden={settingsOpen} className="min-w-0 space-y-4" aria-busy={locked}>
    <TabPanel group="comments-status" value={status}>
    <SearchBox label={en ? "Search this page" : "Cari di halaman ini"} placeholder={en ? "Name, comment or article" : "Nama, komentar, atau artikel"} inputRef={searchInput} testId="comments-search-input"
      onSearch={(value) => { setQuery(value); select([]); }} />
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Aksi massal">
      {controls(chosen)}
      <Button variant="destructive" data-testid="comments-delete-all-button" disabled={locked || !total} onClick={() => confirmDelete({
        all: true, description: en ? `Permanently delete all ${total} comments and replies across all statuses?` : `Hapus permanen seluruh ${total} komentar dari semua status, termasuk balasan?`,
        onConfirm: () => void save({ action: "delete_all", confirmation: "HAPUS", count: total }),
      })}>{en ? "Delete all" : "Hapus semua"} ({total})</Button>
      {!!chosen.length && <span role="status" data-testid="comments-selected-count-status" className="text-sm text-muted">{chosen.length} {en ? "selected" : "terpilih"}</span>}
      <Button className="ml-auto" variant="outline" disabled={locked} onClick={() => { select([]); startRefresh(() => router.refresh()); }}>
        <Icon name="refresh" />Reload
      </Button>
    </div>
    {locked && <p role="status" className="text-sm text-muted">{en ? "Updating comments…" : "Memperbarui komentar…"}</p>}
    {!items.length && <LoadState empty={en ? "No matching comments on this page." : "Tidak ada komentar yang cocok di halaman ini."} />}
    {!!items.length && <CollectionTable label={en ? "Comments" : "Komentar"}>
      <thead><tr>
        <th scope="col"><SelectAll checked={items.length > 0 && chosen.length === items.length} partial={chosen.length > 0} disabled={locked || !items.length}
          onChange={() => select(chosen.length === items.length ? [] : items.map((row) => row.id))} /></th>
        {([
          ["No.", "list"], ["Nama", "person"], ["Email", "mail"], ["Komentar", "comment"], ["Postingan", "articles"],
          ["Waktu Posting", "calendar"], ["Status", "filter"],
        ] as const satisfies readonly (readonly [string, IconName])[]).map(([label, icon]) => <TableHeading key={label} icon={icon}>{label}</TableHeading>)}
        <TableHeading icon="options" className="min-w-[204px] w-[204px] text-right">{en ? "Actions" : "Aksi"}</TableHeading>
      </tr></thead>
      <tbody>
        {items.map((row) => <tr key={row.id} id={"comment-" + row.id} tabIndex={focus === row.id ? -1 : undefined}
          className="scroll-mt-5 align-top target:bg-[var(--color-hover)] focus-visible:outline-focus">
          <td><input type="checkbox" aria-label={`Pilih komentar ${offset + rows.indexOf(row) + 1} dari ${row.name}`} checked={selected.includes(row.id)}
            className="size-4 accent-accent" disabled={locked} onChange={(event) =>
              select(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} /></td>
          <td className="tabular-nums text-muted">{offset + rows.indexOf(row) + 1}</td>
          <td data-label="Nama" className="font-semibold">{row.name}</td>
          <td data-label="Email" className="break-all">{row.email ?? "-"}</td>
          <td data-label="Komentar" className="md:min-w-44">
            <button type="button" className="line-clamp-2 whitespace-pre-wrap text-left break-words hover:underline [overflow-wrap:anywhere]" onClick={() => setDetail(row)}>{row.body}</button>
            {(row.parentId || row.replies > 0) && <p className="mt-1 text-xs text-muted">
              {row.parentId && "Balasan"}{row.parentId && row.replies > 0 && " · "}{row.replies > 0 && `${row.replies} balasan`}
            </p>}
          </td>
          <td data-label="Postingan" className="md:min-w-32 break-words [overflow-wrap:anywhere]"><Link className="text-accent underline" href={"/p/" + row.permalink + "#komentar"} target="_blank" rel="noopener noreferrer">{row.title}</Link></td>
          <td data-label="Waktu" className="whitespace-nowrap text-muted"><time dateTime={row.createdAt}>{dateLabel(row.createdAt)}</time></td>
          <td data-label="Status"><StatusBadge tone={row.status === "approved" ? "green" : row.status === "pending" ? "amber" :
            row.status === "hidden" ? "gray" : "red"}>{states[row.status]}</StatusBadge></td>
          <td className="min-w-[204px] w-[204px] align-middle text-right"><div role="group" aria-label={en ? "Comment actions" : "Aksi komentar"} className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
            <RowAction icon={Check} label={en ? "Approve comment" : "Setujui komentar"} disabled={locked || row.status === "approved" || row.status === "spam"}
              className={compactRowActionClass + " enabled:hover:bg-emerald-50 enabled:hover:text-emerald-700 dark:enabled:hover:bg-emerald-950/40 dark:enabled:hover:text-emerald-400"}
              onClick={() => void save({ action: "status", status: "approved", ids: [row.id] })} />
            <RowAction icon={X} label={en ? "Reject comment" : "Tolak komentar"} disabled={locked || row.status === "rejected"} className={compactRowActionClass}
              onClick={() => void save({ action: "status", status: "rejected", ids: [row.id] })} />
            <RowAction icon={row.status === "approved" ? EyeOff : Eye}
              label={row.status === "approved" ? (en ? "Hide comment" : "Sembunyikan komentar") : (en ? "Show comment" : "Tampilkan komentar")}
              className={compactRowActionClass + " enabled:hover:bg-amber-50 enabled:hover:text-amber-800 dark:enabled:hover:bg-amber-950/40 dark:enabled:hover:text-amber-300"}
              disabled={locked || !["approved", "hidden"].includes(row.status)}
              onClick={() => void save({ action: "status", status: row.status === "approved" ? "hidden" : "approved", ids: [row.id] })} />
            <RowAction icon="reply" label={en ? "Reply to comment" : "Balas Komentar"} disabled={locked || row.status !== "approved"}
              className={compactRowActionClass} onClick={() => setReply(row)} />
            <RowAction icon={Trash2} label={en ? "Delete comment" : "Hapus komentar"} disabled={locked}
              className={compactRowActionClass + " " + dangerRowActionClass} onClick={() => remove([row.id])} />
          </div></td>
        </tr>)}
      </tbody>
    </CollectionTable>}
    {(page > 1 || hasNext) && <nav aria-label="Halaman komentar" className="flex items-center justify-center gap-2 text-sm">
      {page > 1 && <Button asChild variant="outline"><Link href={`?status=${status}&page=${page - 1}`}>Sebelumnya</Link></Button>}
      <span className="text-muted">Halaman {page}</span>
      {hasNext && <Button asChild variant="outline"><Link href={`?status=${status}&page=${page + 1}`}>Berikutnya</Link></Button>}
    </nav>}
    </TabPanel>
    </section>
    <Modal title={detail?.name ?? "Komentar"} description={detail?.title ?? ""} drawer open={!!detail}
      onOpenChange={(open) => { if (!open) setDetail(undefined); }}>
      {detail && <div className="space-y-3">
        {detail.email && <p className="text-sm text-muted">{detail.email}</p>}
        <p className="whitespace-pre-wrap">{detail.body}</p>
        <Link href={"/p/" + detail.permalink + "#komentar"} className="text-accent underline">{en ? "Open article" : "Buka artikel"}</Link>
        {detail.status === "approved" && <Button variant="outline" className="ml-3" onClick={() => { setDetail(undefined); setReply(detail); }}>
          {en ? "Reply" : "Balas"}
        </Button>}
      </div>}
    </Modal>
    <Modal title="Balas Komentar" description={reply ? "Balas kepada " + reply.name : "Balasan penulis"} open={!!reply}
      onOpenChange={(open) => { if (!open) setReply(undefined); }}>
      {reply && <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        const body = new FormData(event.currentTarget).get("body");
        void save({ action: "reply", id: reply.id, body }).then((ok) => { if (ok) setReply(undefined); });
      }}>
        <label>Balasan penulis<textarea className={field} name="body" required maxLength={2000} /></label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={locked}>Balas</Button>
      </form>}
    </Modal>

  </>;
}
