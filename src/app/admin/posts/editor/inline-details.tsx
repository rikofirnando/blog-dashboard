"use client";

import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { Editor } from "@tiptap/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { annotationLimit, commentReactions, parseCommentThread, type CommentAuthor, type CommentThread } from "@/lib/editor-comments";
import { field } from "../../client";

const commentSelector = "[data-comment-thread], [data-editor-comment]";
const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
type Target = { element: HTMLElement; pinned: boolean; fragment: number };

export function InlineDetails({ editor, author, editable, links, smartReply }:
  { editor: Editor; author: CommentAuthor; editable: boolean; links: boolean; smartReply: boolean }) {
  const [target, setTarget] = useState<Target>();
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const element = target?.element;
  const href = element && element instanceof HTMLAnchorElement ? element.getAttribute("href") : null;
  const thread = element ? parseCommentThread(element.getAttribute("data-comment-thread")) : null;
  const legacy = !!element?.hasAttribute("data-editor-comment");
  const legacyText = legacy ? element?.textContent ?? "" : "";
  const comment = !!element?.matches(commentSelector);

  useEffect(() => {
    const root = editor.view.dom;
    function find(value: EventTarget | null) {
      const anchor = value instanceof Element
        ? value.closest<HTMLElement>(commentSelector) ?? (links ? value.closest<HTMLElement>("a[href]") : null)
        : null;
      return anchor && root.contains(anchor) ? anchor : null;
    }
    function targetAt(element: HTMLElement, pinned: boolean): Target {
      const id = element.dataset.commentId;
      const fragments = id ? [...root.querySelectorAll(`[data-comment-id="${CSS.escape(id)}"]`)] : [];
      return { element, pinned, fragment: Math.max(0, fragments.indexOf(element)) };
    }
    function enter(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const anchor = find(event.target);
      if (!anchor || anchor === find(event.relatedTarget)) return;
      clearTimeout(closeTimer.current);
      setTarget((previous) => previous?.pinned ? previous : targetAt(anchor, false));
    }
    function leave(event: PointerEvent) {
      const anchor = find(event.target);
      if (!anchor || anchor === find(event.relatedTarget)) return;
      clearTimeout(closeTimer.current);
      closeTimer.current = setTimeout(() => setTarget((previous) =>
        previous?.element === anchor && !previous.pinned ? undefined : previous), 220);
    }
    function pin(event: MouseEvent | KeyboardEvent) {
      const anchor = find(event.target);
      if (!anchor || (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key))) return;
      const keyboard = event instanceof KeyboardEvent;
      if (keyboard) event.preventDefault();
      clearTimeout(closeTimer.current);
      returnFocus.current = anchor;
      setTarget((previous) => !keyboard && previous?.pinned && previous.element === anchor
        ? undefined : targetAt(anchor, true));
      if (keyboard) requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !find(event.target)) {
        clearTimeout(closeTimer.current);
        setTarget(undefined);
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (panel.current?.contains(document.activeElement)) {
        const anchor = find(returnFocus.current);
        (anchor ?? root).focus({ preventScroll: true });
      }
      setTarget(undefined);
    }
    function onDocumentChange() {
      setTarget((previous) => {
        if (!previous || root.contains(previous.element)) return previous;
        const id = previous.element.dataset.commentId;
        const matches = id && root.querySelectorAll<HTMLElement>(`[data-comment-id="${CSS.escape(id)}"]`);
        const next = matches && (matches[previous.fragment] ?? matches[0]);
        return next ? { ...previous, element: next } : undefined;
      });
    }

    root.addEventListener("pointerover", enter);
    root.addEventListener("pointerout", leave);
    root.addEventListener("click", pin);
    root.addEventListener("keydown", pin);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    editor.on("update", onDocumentChange);
    return () => {
      clearTimeout(closeTimer.current);
      root.removeEventListener("pointerover", enter);
      root.removeEventListener("pointerout", leave);
      root.removeEventListener("click", pin);
      root.removeEventListener("keydown", pin);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
      editor.off("update", onDocumentChange);
    };
  }, [editor, links]);

  useEffect(() => {
    const content = panel.current;
    if (!element || !content) return;
    const stop = autoUpdate(element, content, () => {
      const bounds = element.getBoundingClientRect();
      const canvas = editor.view.dom.getBoundingClientRect();
      content.hidden = bounds.bottom < 0 || bounds.top > innerHeight || !element.checkVisibility();
      const reference = innerWidth - canvas.right > content.offsetWidth + 16
        ? { contextElement: element, getBoundingClientRect: () => new DOMRect(canvas.right, bounds.top, 0, bounds.height) }
        : element;
      void computePosition(reference, content, {
        placement: "right-start", strategy: "fixed", middleware: [offset(8), flip({ fallbackPlacements: ["bottom-start", "left-start"] }), shift({ padding: 8 })],
      }).then(({ x, y }) => { Object.assign(content.style, { left: x + "px", top: y + "px", visibility: "visible" }); });
    });
    return stop;
  }, [editor, element]);

  function update(change: (current: CommentThread) => CommentThread | null) {
    if (!editable || !editor.isEditable || !element) return;
    const { state, view, schema } = editor;
    const tr = state.tr;
    if (legacy) {
      const pos = view.posAtDOM(element, 0);
      const $pos = state.doc.resolve(pos);
      const nodePos = $pos.nodeAfter?.type.name === "editorComment" ? pos : pos - 1;
      const node = state.doc.nodeAt(nodePos);
      if (node?.type.name !== "editorComment") return;
      const next = change(thread ?? {
        id: crypto.randomUUID(), author: null, text: legacyText,
        createdAt: null, resolved: false, replies: [], reactions: [],
      });
      if (next) tr.setNodeMarkup(nodePos, undefined, { text: next.text, thread: next });
      else tr.delete(nodePos, nodePos + node.nodeSize);
      view.dispatch(tr);
      const replacement = next && editor.view.dom.querySelector<HTMLElement>(`[data-comment-id="${next.id}"]`);
      setTarget(replacement ? { element: replacement, pinned: true, fragment: 0 } : undefined);
    } else if (thread) {
      const next = change(thread);
      state.doc.descendants((node, pos) => {
        if (!node.isInline) return;
        for (const mark of node.marks) {
          if (mark.type !== schema.marks.editorCommentAnchor || mark.attrs.thread?.id !== thread.id) continue;
          tr.removeMark(pos, pos + node.nodeSize, mark);
          if (next) tr.addMark(pos, pos + node.nodeSize, mark.type.create({ thread: next }));
        }
      });
      view.dispatch(tr);
    }
  }

  if (!element || (!comment && (!links || !href))) return null;
  const openLink = href && /^(?:https?:\/\/|mailto:|#|\/(?!\/))/i.test(href) && !/[\s\\]/.test(href) ? href : null;
  if (!comment && !openLink) return null;
  return createPortal(<div ref={panel} role="dialog" tabIndex={-1} aria-label={comment ? "Komentar editor" : "Detail tautan"}
    onPointerEnter={() => clearTimeout(closeTimer.current)}
    onPointerLeave={() => { closeTimer.current = setTimeout(() => setTarget((previous) => previous?.pinned ? previous : undefined), 150); }}
    style={{ visibility: "hidden" }}
    className="fixed z-[35] max-h-[70dvh] w-72 max-w-[calc(100vw-1rem)] overflow-auto rounded-lg border border-rule bg-card p-3 text-sm text-ink shadow-xl">
    {comment ? <CommentCard key={thread?.id ?? legacyText} thread={thread} legacyText={legacyText} author={author}
      editable={editable} smartReply={smartReply} update={update} lock={() => setTarget((current) => current && { ...current, pinned: true })} />
      : <a href={openLink!} target="_blank" rel="noopener noreferrer" className="block break-all text-accent underline">{href}</a>}
  </div>, document.body);
}

function CommentCard({ thread, legacyText, author, editable, smartReply, update, lock }:
  { thread: CommentThread | null; legacyText: string; author: CommentAuthor; editable: boolean; smartReply: boolean;
    update: (change: (current: CommentThread) => CommentThread | null) => void; lock: () => void }) {
  const [mode, setMode] = useState<"edit" | "reply">();
  const [message, setMessage] = useState("");
  const text = thread?.text ?? legacyText;
  const own = !thread?.author || thread.author.id === author.id;
  const suggestions = text.includes("?") ? ["Saya cek dulu.", "Bisa jelaskan lebih lanjut?"] : ["Terima kasih!", "Sudah saya perbarui."];

  function start(next: "edit" | "reply") {
    lock();
    setMode(next);
    setMessage(next === "edit" ? text : "");
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const value = message.trim();
    if (!value || value.length > annotationLimit) return;
    if (mode === "edit") update((current) => ({ ...current, text: value }));
    else update((current) => ({ ...current, replies: [...current.replies, {
      id: crypto.randomUUID(), author, createdAt: new Date().toISOString(), text: value,
    }] }));
    setMode(undefined);
  }
  function react(emoji: typeof commentReactions[number]) {
    update((current) => {
      const others = current.reactions.filter((item) => item.user !== author.id || item.emoji !== emoji);
      return { ...current, reactions: others.length !== current.reactions.length || others.length >= 100 ? others : [...others, { user: author.id, emoji }] };
    });
  }

  return <div className="space-y-2.5">
    <div className="flex items-start justify-between gap-1">
      <Identity author={thread?.author ?? undefined} createdAt={thread?.createdAt ?? undefined} />
      {editable && <div className="flex gap-1">
        <Button variant="ghost" className="min-h-7 px-2" aria-label={thread?.resolved ? "Buka kembali komentar" : "Selesaikan komentar"}
          title={thread?.resolved ? "Buka kembali komentar" : "Selesaikan komentar"}
          aria-pressed={!!thread?.resolved} onClick={() => update((current) => ({ ...current, resolved: !current.resolved }))}>✓</Button>
        <details onToggle={(event) => { if (event.currentTarget.open) lock(); }}>
          <summary className="cursor-pointer rounded-md px-2 py-1 hover:bg-[var(--color-hover)]" aria-label="Opsi komentar">⋯</summary>
          <div className="absolute right-3 z-10 grid rounded-md border border-rule bg-card p-1 shadow-md">
            {own && <Button variant="ghost" onClick={(event) => { event.currentTarget.closest("details")!.open = false; start("edit"); }}>Edit</Button>}
            {thread?.replies.length !== 50 && <Button variant="ghost" onClick={(event) => { event.currentTarget.closest("details")!.open = false; start("reply"); }}>Balas</Button>}
            {own && <Button variant="ghost" onClick={() => update(() => null)}>Hapus</Button>}
          </div>
        </details>
      </div>}
    </div>
    {thread?.resolved && <p className="text-xs text-muted">Selesai</p>}
    <p className="whitespace-pre-wrap break-words">{text}</p>
    <div className="flex flex-wrap gap-1" aria-label="Reaksi komentar">
      {commentReactions.map((emoji) => {
        const reactions = thread?.reactions.filter((item) => item.emoji === emoji) ?? [];
        const selected = reactions.some((item) => item.user === author.id);
        return (editable || reactions.length > 0) && <Button key={emoji} variant={selected ? "outline" : "ghost"}
          className="min-h-7 px-1.5 text-xs" disabled={!editable} aria-label={"Reaksi " + emoji} aria-pressed={selected}
          onClick={() => react(emoji)}>{emoji}{reactions.length > 0 && " " + reactions.length}</Button>;
      })}
    </div>
    {thread?.replies.map((reply) => <div key={reply.id} className="space-y-1 border-t border-rule pt-2">
      <Identity author={reply.author} createdAt={reply.createdAt} />
      <p className="whitespace-pre-wrap break-words">{reply.text}</p>
    </div>)}
    {mode && <form onSubmit={submit} className="grid gap-2 border-t border-rule pt-2">
      {mode === "reply" && smartReply && <div aria-label="Smart Reply suggestions" className="flex flex-wrap gap-1">
        {suggestions.map((suggestion) => <Button key={suggestion} type="button" variant="outline"
          className="min-h-7 px-2 text-xs" onClick={() => setMessage(suggestion)}>{suggestion}</Button>)}
      </div>}
      <textarea className={field} rows={2} required maxLength={annotationLimit} value={message}
        aria-label={mode === "edit" ? "Edit komentar" : "Balasan"} onChange={(event) => setMessage(event.target.value)} />
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" onClick={() => setMode(undefined)}>Batal</Button>
        <Button type="submit">{mode === "edit" ? "Simpan" : "Balas"}</Button>
      </div>
    </form>}
  </div>;
}

function Identity({ author, createdAt }: { author?: CommentAuthor; createdAt?: string }) {
  const name = author?.name ?? "Penulis tidak diketahui";
  return <div className="flex min-w-0 items-center gap-2">
    {author?.avatar
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={author.avatar} alt="" className="size-7 shrink-0 rounded-full object-cover" />
      : <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-paper text-xs text-accent">{name.charAt(0).toUpperCase()}</span>}
    <div className="min-w-0 break-words">
      <p className="font-medium">{name}</p>
      {createdAt && <time dateTime={createdAt} className="block text-xs text-muted">{date.format(new Date(createdAt))}</time>}
    </div>
  </div>;
}
