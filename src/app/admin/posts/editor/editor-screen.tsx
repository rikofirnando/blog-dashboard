"use client";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Card } from "@/components/ui/surface";
import type { CommentAuthor } from "@/lib/editor-comments";
import { automaticPermalink } from "@/lib/permalink";
import type { PreviewMessage } from "@/components/preview/frame";
import { useUndoDelete } from "../../undo-delete";
import { useConfirmDelete } from "../../confirm-delete";
import { ApiError, field, request } from "../../client";
import { ArticleList } from "./article-list";
import { publicationDate, publishIssue, type Saved } from "./model";
import { PreviewStudio } from "./preview-studio";
import { createPreviewLink, renderPreview } from "./preview-actions";
import { Revisions } from "./revisions";
import { RichEditor } from "./rich-editor";
import { SettingsSidebar, type Option } from "./sidebar";
import { useDraft } from "./use-draft";
import { ToolbarControl } from "./toolbar-controls";
import { useDashboardEnglish } from "../../language";
import { ToolbarIcon } from "./toolbar-icons";
import { EDITOR_SHORTCUTS, editorShortcut, shortcutBlocked, shortcutButton, shortcutGroups } from "./shortcuts";

export type EditorRights = {
  create: boolean; own: boolean; any: boolean; publish: boolean; remove: boolean; upload: boolean; taxonomy: boolean;
};
const states: Record<string, string> = { draft: "Draf", scheduled: "Terjadwal", published: "Terbit", archived: "Arsip" };

export function EditorScreen({ actorId, commentAuthor, rights, initial, categories, series, authors, partner, siteBase }:
  { actorId: string; commentAuthor: CommentAuthor; rights: EditorRights; initial?: Saved; categories: Option[]; series: Option[]; authors: Option[]; partner?: Option; siteBase: string }) {
  const router = useRouter();
  const removal = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const form = useDraft(actorId, initial, rights.any);
  const [uploading, setUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState(false);
  const [help, setHelp] = useState(false);
  const helpReturnFocus = useRef<HTMLElement>(null);
  const scope = useRef<HTMLDivElement>(null);
  const english = useDashboardEnglish();
  const [showArticles, setShowArticles] = useState(false);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState("");
  const post = form.saved;
  const own = !post || post.authorId === actorId;
  const canEdit = !post ? rights.create : rights.any || (own && rights.own);
  const editable = canEdit && !post?.deletedAt && form.ready && !form.conflict && !working;
  const date = publicationDate(form.publishedOn);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const future = !!date && +date > now;
  const busy = working || !form.ready || uploading || coverUploading || form.conflict;
  const canPublish = !post?.deletedAt && rights.publish && (post || canEdit);
  const canPreview = !post?.deletedAt && (post || canEdit);
  const publishLabel = future ? "Jadwalkan" : post?.status === "published" ? "Perbarui publikasi" : "Terbitkan";

  async function action(work: () => Promise<void>) {
    setWorking(true);
    setError("");
    try { await work(); }
    catch (reason) {
      if (reason instanceof ApiError && reason.code === "VERSION_CONFLICT") form.conflictNow();
      else setError((reason as Error).message);
    } finally { setWorking(false); }
  }

  async function transition(kind: "publish" | "unpublish" | "archive" | "schedule") {
    await action(async () => {
      if (kind === "publish" || kind === "schedule") {
        const issue = publishIssue(form.draft);
        if (issue) { setError(issue); return; }
      }
      const current = await form.save();
      if (!current) return;
      const next = await request<Saved>(`/api/admin/posts/${current.id}/${kind}`, "POST", {
        version: current.version, ...((kind === "schedule" || kind === "publish") && date ? { publishedAt: date.toISOString() } : {}),
      });
      form.accept({ ...next, tags: current.tags }, true);
      if (initial) router.refresh();
      form.setMessage({ publish: "Artikel terbit", schedule: "Publikasi dijadwalkan", archive: "Artikel diarsipkan", unpublish: "Artikel kembali ke draf" }[kind]);
    });
  }

  async function move(restore: boolean) {
    if (!post) return;
    await action(async () => {
      if (!restore && !await form.save()) return;
      const url = `/api/admin/posts/${post.id}`;
      if (restore) {
        const next = await request<Saved>(url + "/restore", "POST");
        form.accept({ ...next, tags: post.tags }, true);
        router.refresh();
        form.setMessage("Artikel dipulihkan");
      } else {
        await request(url, "DELETE");
        window.location.replace("/admin/posts?trash=true");
      }
    });
  }

  function openPermalink(event: MouseEvent<HTMLAnchorElement>) {
    if (post?.status === "published" && !post.deletedAt && !form.dirty && post.permalink === form.draft.permalink) return;
    event.preventDefault();
    const key = crypto.randomUUID();
    const channel = new BroadcastChannel("blog-preview-" + key);
    let closed = false;
    const timeout = setTimeout(close, 30_000);
    let ready = false;
    let message: PreviewMessage | string | undefined;
    function close() {
      closed = true;
      clearTimeout(timeout);
      channel.close();
    }
    function deliver() {
      if (!closed && ready && message) {
        channel.postMessage(message);
        close();
      }
    }
    channel.onmessage = ({ data }: MessageEvent<string>) => {
      if (data !== "article-preview-ready") return;
      ready = true;
      deliver();
    };
    window.open("/preview/studio?channel=" + key, "_blank", "noopener,noreferrer");
    const draft = form.draft;
    void renderPreview(JSON.stringify({
      id: post?.id, title: draft.title, permalink: draft.permalink, language: draft.language, contentJson: draft.contentJson,
      coverMediaId: draft.coverMediaId, coverAlt: draft.coverAlt, seoTitle: draft.seoTitle, metaDescription: draft.metaDescription,
    })).then((data) => {
      message = { type: "article-preview", data, mode: "desktop", locale: draft.language,
        theme: getComputedStyle(document.documentElement).colorScheme === "dark" ? "dark" : "light" };
      deliver();
    }, () => { message = "article-preview-error"; deliver(); });
  }

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    const root = scope.current;
    const target = event.target;
    if (!root || !(target instanceof Element) ||
      (!root.contains(target) && target !== document.body && target !== document.documentElement)) return;
    const id = editorShortcut(event, "page");
    if (!id || shortcutBlocked(target)) return;
    const label = id === "Terbitkan" ? publishLabel :
      id === "Simpan draf" && post?.status === "published" ? "Simpan perubahan" : id;
    const button = shortcutButton(root, label);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) {
      if (button.closest('[aria-label="Mode tampilan editor"]')) button.focus({ preventScroll: true });
      button.click();
    }
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => handleShortcut(event);
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);

  return <div ref={scope} className="space-y-4" data-testid="editor-artikel-page-scope">
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-accent">{post?.deletedAt ? "Trash" : states[post?.status ?? "draft"]}</p>
        <p role="status" aria-live="polite" className="text-sm text-muted">{form.message}</p>
      </div>
      <div data-tour="editor-title" className="space-y-1">
        <label htmlFor="editor-title">Judul artikel</label>
        <div className="flex items-stretch gap-2">
          <input id="editor-title" className={field + " min-w-0 py-3 font-display text-2xl font-bold tracking-tight"}
            placeholder="Tulis judul artikel" value={form.draft.title} readOnly={!editable} maxLength={255} onChange={(event) => {
              const title = event.target.value;
              form.edit({ title, ...(form.draft.permalinkMode === "automatic" && { permalink: title.trim() ? automaticPermalink(title) : "" }) });
            }} />
          {canPublish && <ToolbarControl label={publishLabel} text className="min-h-12 gap-2 px-3 text-sm font-semibold"
            variant="default" disabled={busy} onClick={() => void transition(future ? "schedule" : "publish")}>
            <ToolbarIcon name={future ? "calendar" : "publish"} />
            {publishLabel}
          </ToolbarControl>}
        </div>
      </div>
      <div data-tour="editor-actions" className="flex flex-wrap items-center gap-2">
        {!post?.deletedAt && canEdit && <ToolbarControl label={post?.status === "published" ? "Simpan perubahan" : "Simpan draf"}
          variant="outline" disabled={busy} onClick={() => void action(async () => { await form.save(); })}><ToolbarIcon name="save" /></ToolbarControl>}
        {canPreview && <ToolbarControl label="Preview" aria-pressed={preview} aria-haspopup="dialog"
          active={preview} disabled={busy} onClick={() => setPreview(!preview)}><ToolbarIcon name="preview" /></ToolbarControl>}
        <ToolbarControl label="Bantuan shortcut" aria-haspopup="dialog" onClick={(event) => {
          helpReturnFocus.current = event.detail === 0 && document.activeElement instanceof HTMLElement && document.activeElement !== document.body
            ? document.activeElement : event.currentTarget;
          setHelp(true);
        }}>?</ToolbarControl>
        <ToolbarControl label="Daftar artikel" variant="outline" onClick={() => setShowArticles(true)}>
          <ToolbarIcon name="articles" />
        </ToolbarControl>
        {post && rights.publish && !post.deletedAt && post.status !== "archived" && <ToolbarControl label="Arsipkan"
          disabled={busy} onClick={() => void transition("archive")}><ToolbarIcon name="archive" /></ToolbarControl>}
        {post && canEdit && !post.deletedAt && <ToolbarControl label="Riwayat revisi"
          disabled={busy} onClick={() => setHistory(true)}><ToolbarIcon name="history" /></ToolbarControl>}
        {post && rights.remove && <ToolbarControl label={post.deletedAt ? "Pulihkan artikel" : "Pindahkan ke Trash"}
          variant={post.deletedAt ? "outline" : "destructive"} disabled={busy || removal.waiting} onClick={() => {
            if (post.deletedAt) void move(true);
            else confirmDelete({ description: `Pindahkan “${post.title}” ke Trash?`,
              onConfirm: () => removal.queue("Artikel akan dipindahkan ke Trash.", () => void move(false)) });
          }}>
          <ToolbarIcon name={post.deletedAt ? "restore" : "trash"} />
        </ToolbarControl>}
        {post && rights.publish && !post.deletedAt && post.status !== "draft" && <span className="ml-auto"><ToolbarControl label="Kembalikan ke draf"
          disabled={busy} onClick={() => void transition("unpublish")}><ToolbarIcon name="restore" /></ToolbarControl></span>}
      </div>
      {error && <p role="alert" className="text-sm font-medium text-[var(--color-danger)]">{error}</p>}
    </Card>
    {confirmation}
    {removal.toast}
    {showArticles && <ArticleList close={() => setShowArticles(false)} canDelete={rights.remove} actorId={actorId} editAny={rights.any} editOwn={rights.own} open={(id) => {
      if (id === post?.id) { setShowArticles(false); return; }
      void action(async () => {
        if (form.dirty && !await form.save()) {
          setShowArticles(false);
          return;
        }
        setShowArticles(false);
        router.push("/admin/posts/" + id);
      });
    }} />}
    {help && <Modal title={english ? "Keyboard shortcuts" : "Bantuan shortcut"}
      description={english ? "Formatting and insertion shortcuts work in Compose. Find and Replace also works in source views."
        : "Pintasan format dan sisipan aktif di Compose. Cari & Ganti juga aktif di tampilan sumber."}
      framed open onOpenChange={setHelp} testId="editor-artikel-shortcut-dialog" closeLabel={english ? "Close" : "Tutup"}
      returnFocus={() => helpReturnFocus.current?.focus()}>
      <div className="grid min-h-0 gap-5 overflow-y-auto p-4 sm:grid-cols-2 sm:px-6">
        {Object.entries(shortcutGroups).map(([group, titles]) => {
          const actions = new Map<string, typeof EDITOR_SHORTCUTS>();
          for (const shortcut of EDITOR_SHORTCUTS) {
            if (shortcut.group !== group) continue;
            const siblings = actions.get(shortcut.id);
            if (siblings) siblings.push(shortcut);
            else actions.set(shortcut.id, [shortcut]);
          }
          return <section key={group} className="min-w-0">
            <h3 className="mb-1 font-semibold text-ink">{titles[english ? 1 : 0]}</h3>
            <dl className="text-sm">
              {[...actions].map(([id, shortcuts]) => <div key={id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-rule py-1.5">
                <dt>{id === "Terbitkan" ? "Terbitkan / Jadwalkan / Perbarui publikasi" : shortcuts[0].label}</dt>
                <dd className="flex flex-wrap gap-1">
                  {shortcuts.map(({ keys }) => <kbd key={keys} className="rounded border border-rule bg-paper px-1.5 py-0.5 font-mono text-xs text-ink shadow-sm">{keys}</kbd>)}
                </dd>
              </div>)}
            </dl>
          </section>;
        })}
      </div>
    </Modal>}
    {preview && <PreviewStudio draft={form.draft} id={post?.id} canPublish={rights.publish} close={() => {
      setPreview(false);
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('button[aria-label="Preview"]')?.focus());
    }}
      share={async () => {
        const current = await form.save();
        return current ? createPreviewLink(current.id) : undefined;
      }} />}
    <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <RichEditor key={form.reset} value={form.draft.contentJson} commentAuthor={commentAuthor} language={form.draft.language}
        fileName={automaticPermalink(form.draft.permalink || form.draft.title)} editable={editable} canUpload={rights.upload}
        onUploadState={setUploading} onChange={(contentJson) => form.edit({ contentJson })} />
      <SettingsSidebar draft={form.draft} saved={post} date={form.publishedOn} onDate={form.date} onChange={form.edit}
        editable={editable} canUpload={rights.upload} onCoverUpload={setCoverUploading} any={rights.any} categories={categories} series={series} authors={authors}
        translation={partner} canManage={rights.taxonomy} siteBase={siteBase} onPermalinkClick={openPermalink} />
    </div>
    <Modal title="Konflik penyimpanan" description="Sesi lain sudah menyimpan versi baru. Pilih versi yang ingin dipakai."
      open={form.conflict} dismissible={false} onOpenChange={() => {}}>
      <div className="space-y-3">
        <p role="status">{form.message}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={working} onClick={() => void action(() => form.resolve(false))}>Muat versi terbaru</Button>
          {rights.any && <Button disabled={working} onClick={() => void action(() => form.resolve(true))}>Timpa</Button>}
        </div>
      </div>
    </Modal>
    {history && post && <Revisions id={post.id} draft={form.draft} busy={busy} close={() => setHistory(false)}
      restore={(revision) => action(async () => {
        const current = await form.save();
        if (!current) return;
        const next = await request<Saved>(`/api/admin/posts/${post.id}/revisions/${revision}/restore`, "POST", { version: current.version });
        form.accept(next, true);
        form.setMessage("Revisi dipulihkan");
        setHistory(false);
      })} />}
  </div>;
}
