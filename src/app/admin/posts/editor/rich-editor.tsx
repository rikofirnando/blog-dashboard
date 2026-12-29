"use client";
import Script from "next/script";
import { EditorContent, ReactNodeViewRenderer, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import type { JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { articleExtensions, ArticleCodeBlock, AudioPlayer, LocalVideo, OnlineEmbed, PdfDocument, ResizableImage } from "@/editor/extensions";
import { ArticleFormattingShortcuts, changeTextBlocks } from "@/editor/format-commands";
import { Card } from "@/components/ui/surface";
import { uploadAsset, type MediaAsset } from "../../media/upload";
import { insertPdf, slashCommands, SlashMenu, type SlashState, type ToolPanel } from "./commands";
import { EditorContextMenu, type MenuPoint } from "./context-menu";
import { documentStats } from "./model";
import { AudioView, ImageEditing, ImageView, PdfView, VideoView } from "./nodes";
import { ToolDialog } from "./tool-dialog";
import dynamic from "next/dynamic";
import { sketchFitsDocument, sketchHeight, sketchWidth } from "@/lib/sketch-input";
import { InlineTools, Toolbar } from "./toolbar";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";
import { SourceActions, type SourceSnapshot } from "./source-actions";
import type { SourceMode } from "./source-format";
import { TableHandles } from "./table-handles";
import { editorShortcut, shortcutAlignment, shortcutBlocked, shortcutButton } from "./shortcuts";
import type { CommentAuthor } from "@/lib/editor-comments";
import { InlineDetails } from "./inline-details";
import { PreferencesDialog } from "./preferences-dialog";
import { preferenceStore, typingPreferences, withTypingPreferences, type Preferences } from "./preferences";
import { codeBlockView, codeSyntaxPlugin } from "./code-block-view";
import { FindReplacePanel } from "./find-replace-panel";
import { replaceRichMatches, replaceSourceMatches, type Match } from "./find-replace";

const clientExtensions = articleExtensions.map((extension) => {
  if (extension.name === "codeBlock") return ArticleCodeBlock.extend({ addNodeView: () => codeBlockView, addProseMirrorPlugins: () => [codeSyntaxPlugin()] });
  if (extension.name === "resizableImage") return ResizableImage.extend({ addNodeView: () => ReactNodeViewRenderer(ImageView) });
  if (extension.name === "localVideo") return LocalVideo.extend({ addNodeView: () => ReactNodeViewRenderer(VideoView) });
  if (extension.name === "onlineEmbed") return OnlineEmbed.extend({ addNodeView: () => ReactNodeViewRenderer(VideoView) });
  if (extension.name === "audioPlayer") return AudioPlayer.extend({ addNodeView: () => ReactNodeViewRenderer(AudioView) });
  if (extension.name === "pdfDocument") return PdfDocument.extend({ addNodeView: () => ReactNodeViewRenderer(PdfView) });
  return extension;
});
const modes = { compose: "Compose View", markdown: "Markdown View", html: "HTML View" } as const;
type ViewMode = keyof typeof modes;
const PaintDialog = dynamic(() => import("./paint").then((module) => module.PaintDialog));

const imageFile = (file: File) => /^image\//.test(file.type) || /\.(png|jpe?g|gif|webp|avif|hei[cf])$/i.test(file.name);

function revealSourceMatch(input: HTMLTextAreaElement, from: number) {
  // Textarea selections have no DOM range to scroll into view. Mirror the wrap and line metrics.
  const style = getComputedStyle(input);
  const mirror = document.createElement("div");
  Object.assign(mirror.style, {
    position: "fixed", visibility: "hidden", pointerEvents: "none", inset: "0 auto auto 0",
    width: input.clientWidth + "px", boxSizing: "border-box", padding: style.padding,
    font: style.font, letterSpacing: style.letterSpacing, lineHeight: style.lineHeight,
    whiteSpace: style.whiteSpace, overflowWrap: style.overflowWrap, wordBreak: style.wordBreak, tabSize: style.tabSize,
  });
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.append(input.value.slice(0, from), marker, input.value.slice(from));
  input.after(mirror);
  const line = marker.offsetTop;
  const lineBottom = line + marker.offsetHeight;
  if (line < input.scrollTop) input.scrollTop = line;
  else if (lineBottom > input.scrollTop + input.clientHeight) input.scrollTop = lineBottom - input.clientHeight;
  mirror.remove();
}

export function RichEditor({ value, fileName, editable, canUpload, onChange, onUploadState, commentAuthor, language }:
  { value: JSONContent; commentAuthor: CommentAuthor; language: "id" | "en"; fileName: string; editable: boolean; canUpload: boolean; onChange: (value: JSONContent) => void; onUploadState: (busy: boolean) => void }) {
  const [findOpen, setFindOpen] = useState(false);
  const findId = useId();
  const findReturnFocus = useRef<HTMLElement | null>(null);
  const [panel, setPanel] = useState<ToolPanel>();
  const [slash, setSlash] = useState<SlashState>();
  const [contextMenu, setContextMenu] = useState<MenuPoint & { selection?: { from: number; to: number } }>();
  const [commentRange, setCommentRange] = useState<{ from: number; to: number }>();
  const closeContextMenu = useCallback(() => setContextMenu(undefined), []);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number>();
  const [mode, setMode] = useState<ViewMode>("compose");
  const [source, setSource] = useState("");
  const sourceInput = useRef<HTMLTextAreaElement>(null);
  const [history, setSourceHistory] = useState<{ items: SourceSnapshot[]; index: number }>({ items: [], index: 0 });
  const clipboard = useRef("");
  const [sourceError, setSourceError] = useState("");
  const [switching, setSwitching] = useState(false);
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);
  const sourceModule = useRef<typeof import("./source-format")>(undefined);
  const committedSource = useRef("");
  const sourceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const bubbleOptions = useMemo(() => ({ placement: "top" as const, offset: 8, scrollTarget: canvas ?? undefined }), [canvas]);
  const slashExtension = useMemo(() => slashCommands(setPanel, setSlash), [setPanel, setSlash]);
  const [store] = useState(() => preferenceStore("riko-editor-preferences:" + commentAuthor.id));
  const [preferences, setPreferences] = useState(store.read);
  const [painting, setPainting] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const extensions = useMemo(() => [...clientExtensions.map((extension) => withTypingPreferences(extension, store.read)),
    ArticleFormattingShortcuts, slashExtension, typingPreferences(store.read)], [slashExtension, store]);
  function savePreferences(value: Preferences) {
    setPreferences(value);
    setPreferencesOpen(false);
    try { store.save(value); }
    catch { setError("Preferences hanya tersimpan untuk sesi ini."); }
  }
  const editor = useEditor({
    extensions,
    content: value, immediatelyRender: false, shouldRerenderOnTransaction: true, editable,
    editorProps: {
      attributes: { "aria-label": "Isi artikel", role: "textbox", "aria-multiline": "true",
        lang: language, spellcheck: String(preferences.spelling), autocorrect: preferences.spelling ? "on" : "off", autocapitalize: "off" },
      handleDOMEvents: {
        contextmenu(view, event) {
          if (!view.editable || event.defaultPrevented) return false;
          event.preventDefault();
          if (view.state.selection.empty) {
            const position = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (position) view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(position.pos))));
          }
          const cell = event.target instanceof Element ? event.target.closest("td,th") : null;
          const tableCell = cell && view.dom.contains(cell)
            ? Selection.near(view.state.doc.resolve(view.posAtDOM(cell, 0))).from : null;
          setContextMenu({ x: event.clientX, y: event.clientY, tableCell, selection: view.state.selection });
          return true;
        },
      },
      handleKeyDown(view, event) {
        const target = event.target;
        if (event.isComposing || view.composing) return false;
        const shortcut = view.editable && target === view.dom && editorShortcut(event, "editor");
        if (shortcut && !shortcutBlocked(view.dom)) {
          const align = shortcutAlignment[shortcut];
          if (align && editor) {
            event.preventDefault();
            changeTextBlocks(editor, { textAlign: align }, false);
            return true;
          }
          const toolbar = view.dom.closest("[data-rich-editor]")?.querySelector('[aria-label="Toolbar editor"]');
          const tool = toolbar && shortcutButton(toolbar, shortcut);
          const input = shortcut === "Emoji callout" && toolbar?.querySelector<HTMLInputElement>('input[aria-label="Emoji callout"]');
          if (tool || input) {
            event.preventDefault();
            if (!event.repeat) {
              if (input) input.focus();
              else if (tool?.getAttribute("role") === "combobox") {
                tool.focus();
                tool.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
              } else tool?.click();
            }
            return true;
          }
        }
        if (!view.editable || (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey))) return false;
        const rect = view.coordsAtPos(view.state.selection.head);
        const selection = view.state.selection;
        setContextMenu({ x: rect.left, y: rect.bottom, selection, image: selection instanceof NodeSelection && selection.node.type.name === "resizableImage" });
        return true;
      },
      handlePaste(_view, event) {
        const files = Array.from(event.clipboardData?.files ?? []).filter(imageFile);
        if (!files.length || !canUpload || !editable) return false;
        event.preventDefault();
        void uploadFiles(files);
        return true;
      },
      handleDrop(_view, event, _slice, moved) {
        const files = Array.from(event.dataTransfer?.files ?? []).filter(imageFile);
        if (moved || !files.length || !canUpload || !editable) return false;
        event.preventDefault();
        const position = editor?.view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (position) editor?.commands.setTextSelection(position.pos);
        void uploadFiles(files);
        return true;
      },
    },
    onUpdate: ({ editor: instance }) => onChange(instance.getJSON()),
  });

  useEffect(() => {
    function remember(event: ClipboardEvent) {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "password") return;
      if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) && target.selectionStart !== null) {
        const text = target.value.slice(target.selectionStart, target.selectionEnd ?? target.selectionStart);
        if (text) clipboard.current = text;
      } else if (editor && target instanceof Node && editor.view.dom.contains(target)) {
        const selection = editor.state.selection;
        if (!selection.empty) clipboard.current = editor.view.serializeForClipboard(selection.content()).text;
      } else {
        const text = document.getSelection()?.toString();
        if (text) clipboard.current = text;
      }
    }
    document.addEventListener("copy", remember, true);
    document.addEventListener("cut", remember, true);
    return () => {
      document.removeEventListener("copy", remember, true);
      document.removeEventListener("cut", remember, true);
    };
  }, [editor]);

  useEffect(() => { if (editor) editor.setEditable(editable, false); }, [editor, editable]);
  useEffect(() => () => clearTimeout(sourceTimer.current), []);
  useEffect(() => {
    if (mode === "compose" || !editable) return;
    function confirmPendingSource(event: BeforeUnloadEvent) {
      if (source === committedSource.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", confirmPendingSource);
    return () => window.removeEventListener("beforeunload", confirmPendingSource);
  }, [editable, mode, source]);

  function commitSource(kind: SourceMode, text: string) {
    clearTimeout(sourceTimer.current);
    if (!editor || editor.isDestroyed || !editable || !sourceModule.current) return true;
    if (text === committedSource.current) {
      setSourceError("");
      return true;
    }
    try {
      sourceModule.current.importSource(editor, kind, text);
      committedSource.current = text;
      setSourceError("");
      return true;
    } catch (reason) {
      setSourceError(reason instanceof Error ? reason.message : "Sumber artikel tidak dapat dibaca.");
      return false;
    }
  }

  function showSource(snapshot: SourceSnapshot, selection: boolean) {
    if (mode === "compose") return;
    setSource(snapshot.text);
    clearTimeout(sourceTimer.current);
    sourceTimer.current = setTimeout(() => commitSource(mode, snapshot.text), 400);
    if (selection) requestAnimationFrame(() => {
      const input = sourceInput.current;
      if (input?.value === snapshot.text) {
        input.focus({ preventScroll: true });
        input.setSelectionRange(snapshot.from, snapshot.to);
      }
    });
  }

  function recordSource(snapshot: SourceSnapshot, selection = false) {
    const stack = history;
    if (stack.items[stack.index]?.text === snapshot.text) return;
    const previous = stack.items.slice(0, stack.index + 1);
    const input = sourceInput.current;
    if (selection && input && previous[stack.index]) {
      previous[stack.index] = { ...previous[stack.index], from: input.selectionStart, to: input.selectionEnd };
    }
    const items = [...previous, snapshot].slice(-60);
    // Bound the retained source text for large documents.
    let size = 0;
    let start = items.length - 1;
    while (start > 0 && (size += items[start].text.length) < 2_000_000) start--;
    setSourceHistory({ items: items.slice(start), index: items.length - start - 1 });
    showSource(snapshot, selection);
  }

  function stepSource(offset: -1 | 1) {
    const stack = history;
    const next = stack.index + offset;
    if (!editable || !stack.items[next]) return;
    setSourceHistory({ ...stack, index: next });
    showSource(stack.items[next], true);
  }

  async function changeMode(next: ViewMode) {
    if (!editor || editor.isDestroyed || switching || next === mode) return;
    if (mode !== "compose" && !commitSource(mode, source)) return;
    setSwitching(true);
    try {
      if (next !== "compose") {
        sourceModule.current ??= await import("./source-format");
        if (editor.isDestroyed) return;
        const contents = sourceModule.current.exportSource(editor, next);
        committedSource.current = contents;
        setSource(contents);
        setSourceHistory({ items: [{ text: contents, from: 0, to: 0 }], index: 0 });
      }
      setSourceError("");
      setSlash(undefined);
      closeContextMenu();
      canvas?.scrollTo(0, 0);
      setMode(next);
    } catch {
      setSourceError("Mode sumber tidak dapat dimuat.");
    } finally {
      setSwitching(false);
    }
  }

  function addAsset(asset: MediaAsset, instance: Editor | null = editor) {
    if (!instance || instance.isDestroyed || !instance.isEditable) return;
    if (asset.kind === "file") {
      insertPdf(instance, { mediaId: asset.id });
      return;
    }
    instance.chain().focus().insertContent(asset.kind === "audio" ? {
      type: "audioPlayer", attrs: { mediaId: asset.id },
    } : asset.kind === "video" ? {
      type: "localVideo", attrs: { mediaId: asset.id },
    } : {
      type: "resizableImage", attrs: { mediaId: asset.id, alt: asset.altText ?? "", width: 100, align: "center" },
    }).run();
  }

  async function uploadFiles(files: File[]) {
    if (!canUpload || progress !== undefined) return;
    setError("");
    setProgress(0);
    onUploadState(true);
    try {
      for (const file of files) {
        const asset = await uploadAsset(file, setProgress);
        addAsset(asset);
      }
    } catch (reason) { setError((reason as Error).message); }
    finally { setProgress(undefined); onUploadState(false); }
  }

  const stats = documentStats(value);
  const compose = mode === "compose";
  const lines = compose ? stats.lines : source.split("\n").length;
  const padding = "px-5 py-4 sm:px-8";

  function openFind(trigger: HTMLElement) {
    if (!findOpen) findReturnFocus.current = trigger;
    setFindOpen(true);
    requestAnimationFrame(() => document.getElementById(findId + "-query")?.focus());
  }

  function closeFind() {
    setFindOpen(false);
    const target = findReturnFocus.current?.isConnected ? findReturnFocus.current : sourceInput.current ?? editor?.view.dom;
    target?.focus({ preventScroll: true });
  }

  function handleFindKey(event: KeyboardEvent) {
    if (!editable || panel || painting || preferencesOpen || event.nativeEvent.isComposing ||
      !(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target) || shortcutBlocked(event.target)) return;
    const inFindPanel = document.getElementById(findId)?.contains(event.target);
    const inDocument = event.target === sourceInput.current || event.target === editor?.view.dom;
    if (findOpen && event.key === "Escape" && (inFindPanel || inDocument)) {
      event.preventDefault();
      event.stopPropagation();
      closeFind();
    } else if ((inFindPanel || inDocument) && editorShortcut(event.nativeEvent, "find")) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) openFind(event.target);
    }
  }

  function selectMatch({ from, to }: Match) {
    if (compose && editor) {
      editor.view.focus();
      editor.chain().setTextSelection({ from, to }).scrollIntoView().run();
    } else {
      const input = sourceInput.current;
      if (!input) return;
      input.focus({ preventScroll: true });
      input.setSelectionRange(from, to);
      revealSourceMatch(input, from);
    }
  }

  function replaceMatches(matches: Match[], replacement: string) {
    if (!editor) return source;
    if (!editable) return compose ? editor.state.doc : source;
    if (compose) {
      const transaction = replaceRichMatches(editor.state, matches, replacement);
      if (transaction.docChanged) {
        editor.view.dispatch(transaction);
        editor.view.dispatch(closeHistory(editor.state.tr));
      }
      editor.view.focus();
      return editor.state.doc;
    }
    const text = replaceSourceMatches(source, matches, replacement);
    if (text !== source) {
      const cursor = matches[0].from + replacement.length;
      recordSource({ text, from: cursor, to: cursor }, true);
    }
    return text;
  }

  function openImageMenu(event: MouseEvent | KeyboardEvent) {
    const image = event.target instanceof Element ? event.target.closest("[data-image-node]") : null;
    if (!editor?.isEditable || !image || !editor.view.dom.contains(image)) return;
    const pos = editor.view.posAtDOM(image, 0);
    if (editor.state.doc.nodeAt(pos)?.type.name !== "resizableImage") return;
    event.preventDefault();
    event.stopPropagation();
    editor.commands.setNodeSelection(pos);
    const rect = image.getBoundingClientRect();
    setContextMenu({ x: "clientX" in event ? event.clientX : rect.left, y: "clientY" in event ? event.clientY : rect.bottom, image: true });
  }

  return <Card data-rich-editor onKeyDownCapture={handleFindKey} className="flex min-w-0 flex-col p-0 sm:p-0">
    <Script src="/article-audio.js" />
    {compose && <Script type="module" src="/code-tools/toolbar.js" />}
    <Script src="/article-video.js" />
    <Script type="module" src="/article-pdf.js" />
    <div data-tour="editor-format" className="sticky top-[var(--dashboard-topbar-height,0px)] z-20 rounded-t-card bg-card">
      <div role="group" aria-label="Mode tampilan editor" className="flex min-h-[42px] flex-nowrap items-center justify-end gap-1 border-b border-rule px-2 py-1 sm:px-3">
        {!compose && <SourceActions mode={mode} fileName={fileName} input={sourceInput} editable={editable}
          canUndo={history.index > 0} canRedo={history.index + 1 < history.items.length}
          step={stepSource} replace={(snapshot) => recordSource(snapshot, true)} memoryRef={clipboard} />}
        {editor && editable && <ToolbarControl label="Cari & Ganti"
          active={findOpen} aria-expanded={findOpen} aria-controls={findOpen ? findId : undefined}
          data-testid="editor-artikel-cari-button"
          onClick={(event) => findOpen ? closeFind() : openFind(event.currentTarget)}>
          <ToolbarIcon name="search" />
        </ToolbarControl>}
        {compose && <ToolbarControl label="Preferences" aria-haspopup="dialog" onClick={() => setPreferencesOpen(true)}>
          <ToolbarIcon name="settings" />
        </ToolbarControl>}
        <span className={compose ? "mr-1 text-xs text-muted" : "mr-1 hidden text-xs text-muted xl:inline"}>{modes[mode]}</span>
        {(["compose", "markdown", "html"] as const).map((view) => <ToolbarControl key={view} label={modes[view]}
          aria-pressed={mode === view} active={mode === view} disabled={!editor || switching}
          onClick={() => void changeMode(view)}><ToolbarIcon name={view} /></ToolbarControl>)}
      </div>
      {editor && editable && compose && <Toolbar editor={editor} open={setPanel} paint={() => setPainting(true)} />}
      {editor && editable && findOpen && <FindReplacePanel id={findId} content={compose ? editor.state.doc : source}
        select={selectMatch} replace={replaceMatches} close={closeFind} />}
      {editor && editable && painting && <PaintDialog close={() => setPainting(false)} save={(sketchData, src, alt) => {
        const attrs = { sketchData, src, alt, pixelWidth: sketchData.canvasWidth ?? sketchWidth, pixelHeight: sketchData.canvasHeight ?? sketchHeight };
        if (!sketchFitsDocument(editor.getJSON(), attrs)) return false;
        return editor.chain().focus().insertContent({ type: "resizableImage", attrs }).run();
      }} />}
    </div>
    {editor && editable && compose && !panel && !contextMenu && <BubbleMenu data-bubble-menu="true" editor={editor} options={bubbleOptions}
      className="rounded-lg border border-rule bg-card p-1 shadow-lg"><InlineTools compact editor={editor} open={setPanel} /></BubbleMenu>}
    {error && <p role="alert" className="px-4 pt-3 text-[var(--color-danger)]">{error}</p>}
    {progress !== undefined && <div role="status" className="flex flex-wrap items-center gap-2 px-4 pt-3">
      {progress === 100 ? "Memproses media…" : "Mengunggah media…"} <progress aria-label="Progres media editor" value={progress} max={100} />
    </div>}
    {sourceError && <p role="alert" className="px-4 py-2 text-[var(--color-danger)]">{sourceError}</p>}
    <div className="relative min-h-[clamp(19rem,58dvh,44rem)] min-w-0 flex-1 bg-[var(--color-canvas)]">
      <div ref={setCanvas} hidden={!compose} className="absolute inset-0 overflow-auto"
        onContextMenuCapture={openImageMenu} onKeyDownCapture={(event) => {
          if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) openImageMenu(event);
        }}>
        <ImageEditing value={editable}>
          <EditorContent editor={editor}
            className={"article-body editor-text flex min-h-full min-w-0 flex-col [&>.tiptap]:flex-1 [&>.tiptap>:first-child]:mt-0 " + padding} />
        </ImageEditing>
      </div>
      {!compose && <textarea key={mode} ref={sourceInput} aria-label={modes[mode]} spellCheck={false} readOnly={!editable}
        className={"editor-text absolute inset-0 block size-full resize-none border-0 bg-[var(--color-canvas)] text-ink focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-focus " + padding}
        value={source} onChange={(event) => {
          const { value, selectionStart, selectionEnd } = event.currentTarget;
          recordSource({ text: value, from: selectionStart, to: selectionEnd });
        }} onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || !editable || shortcutBlocked(event.currentTarget) ||
            !(event.ctrlKey || event.metaKey) || event.altKey) return;
          const key = event.key.toLowerCase();
          if (key === "z" || key === "y") {
            event.preventDefault();
            stepSource(key === "y" || event.shiftKey ? 1 : -1);
          }
        }} onBlur={(event) => commitSource(mode, event.currentTarget.value)} />}
    </div>
    {compose && editor && editable && canvas && !contextMenu && !panel && <TableHandles editor={editor} canvas={canvas} />}
    {compose && contextMenu && editor && editable && <EditorContextMenu editor={editor} point={contextMenu}
      close={closeContextMenu} open={(next) => {
        if (next === "editorComment") setCommentRange(contextMenu.selection);
        setPanel(next);
      }} clipboard={clipboard} reportError={setError} />}
    {compose && editor && !panel && !preferencesOpen && <InlineDetails editor={editor} author={commentAuthor}
      editable={editable} smartReply={preferences.smartReply} links={preferences.linkDetails} />}
    {preferencesOpen && <PreferencesDialog value={preferences} save={savePreferences} close={() => setPreferencesOpen(false)} />}
    {compose && slash && editable && <SlashMenu state={slash} />}
    {panel && editor && <ToolDialog key={panel} panel={panel} editor={editor} commentRange={commentRange} close={() => setPanel(undefined)}
      author={commentAuthor} canUpload={canUpload} upload={(file) => void uploadFiles([file])} insertAsset={addAsset} />}
    <footer className="flex flex-wrap gap-x-4 gap-y-1 border-t border-rule px-5 py-3 text-sm text-muted" aria-label="Statistik artikel">
      <span>{stats.words} kata</span><span>{stats.characters} karakter</span><span>{lines} baris</span><span>{stats.minutes} menit baca</span>
    </footer>
  </Card>;
}
