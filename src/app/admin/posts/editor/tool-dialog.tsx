"use client";
import { SingleSelect } from "@/components/ui/single-select";
import type { CommentAuthor, CommentThread } from "@/lib/editor-comments";
import type { Editor } from "@tiptap/react";
import { useState, type FormEvent } from "react";
import { codeLanguage, codeLanguages } from "@/lib/code-language";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { pdfLinkInput } from "@/lib/pdf-input";
import { audioSource, videoSource } from "@/lib/media-url";
import { audioFileAccept, imageFileAccept, videoFileAccept } from "@/lib/media-path";
import { annotationLimit } from "@/editor/annotations";
import { field, formText } from "../../client";
import { MediaPicker } from "../../media/media-picker";
import type { MediaAsset } from "../../media/upload";
import { insertPdf, type ToolPanel } from "./commands";
import { PostLookup } from "./post-lookup";
import { ToolbarControl } from "./toolbar-controls";

const labels = {
  link: ["Tautan", "Masukkan URL atau cari judul artikel."],
  "external-link": ["Tautan eksternal", "Masukkan URL HTTP atau HTTPS."],
  code: ["Blok kode", "Pilih bahasa dan pengaturan tampilan kode."],
  embed: ["Embed video", "Sematan video mendukung YouTube, Vimeo, dan URL file MP4, WebM, atau OGV."],
  pdf: ["Sisipkan PDF", "Masukkan URL PDF, unggah dokumen, atau pilih dari pustaka."],
  audio: ["Sisipkan Audio", "Unggah audio dari perangkat atau pilih dari pustaka"],
  image: ["Sisipkan gambar", "Unggah gambar dari perangkat atau pilih dari pustaka."],
  video: ["Sisipkan video", "Unggah video dari perangkat atau pilih dari pustaka."],
} as const;

const supportedFormats = {
  audio: `Format audio yang didukung: ${audioFileAccept.split(",").join(", ")}`,
  image: `Format gambar yang didukung: ${imageFileAccept.split(",").join(", ")} (.svg khusus Super Admin)`,
  video: `Format video yang didukung: ${videoFileAccept.split(",").join(", ")}`,
};

const annotations = {
  inlineMath: ["Math", "Rumus LaTeX", "Sisipkan rumus di dalam baris teks."],
  mathBlock: ["Math block", "Rumus LaTeX", "Sisipkan rumus sebagai blok tersendiri."],
  footnote: ["Footnote", "Isi catatan kaki", "Catatan kaki ditampilkan di akhir artikel."],
  editorComment: ["Comment", "Catatan untuk editor", "Catatan tersimpan di editor."],
} as const;

type AnnotationPanel = keyof typeof annotations;
type CommentRange = { from: number; to: number };

function AnnotationDialog({ panel, editor, close, author, commentRange }:
  { panel: AnnotationPanel; editor: Editor; close: () => void; author: CommentAuthor; commentRange?: CommentRange }) {
  const [title, label, description] = annotations[panel];
  const { from, to } = panel === "editorComment" && commentRange ? commentRange : editor.state.selection;
  const selectedText = editor.state.doc.textBetween(from, to, panel === "mathBlock" ? "\n" : " ");
  const isMath = panel === "inlineMath" || panel === "mathBlock";
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = formText(new FormData(event.currentTarget), "annotation").trim();
    if (!text || text.length > annotationLimit) {
      setError("Masukkan isi hingga 2.000 karakter.");
      return;
    }
    const chain = editor.chain().focus();
    const textNode = { type: "text", text };
    if (panel === "inlineMath") {
      if (text === selectedText && !editor.state.selection.empty) chain.setMark("inlineMath");
      else chain.insertContent({ ...textNode, marks: [{ type: "inlineMath" }] });
    } else if (panel === "mathBlock") {
      chain.insertContent({ type: "mathBlock", content: [textNode] });
    } else if (panel === "editorComment") {
      const thread: CommentThread = { id: crypto.randomUUID(), author, text, createdAt: new Date().toISOString(), resolved: false, replies: [], reactions: [] };
      if (selectedText.trim()) chain.setTextSelection({ from, to }).setMark("editorCommentAnchor", { thread });
      else chain.insertContentAt(to, { type: panel, attrs: { text, thread } });
    } else {
      chain.insertContentAt(editor.state.selection.to, { type: panel, attrs: { text } });
    }
    if (chain.run()) close();
    else setError("Tidak dapat menyisipkan isi di posisi ini.");
  }

  return <Modal title={title} description={description}
    open onOpenChange={(open) => { if (!open) close(); }}>
    <form method="post" onSubmit={submit} className="space-y-3">
      <label className="block">{label}
        {panel === "inlineMath" ? <input className={field} name="annotation" required maxLength={annotationLimit} defaultValue={selectedText} />
          : <textarea className={field} name="annotation" rows={3} required maxLength={annotationLimit} defaultValue={isMath ? selectedText : ""} />}
      </label>
      {error && <p role="alert">{error}</p>}
      <Button type="submit">Sisipkan</Button>
    </form>
  </Modal>;
}

function validLink(href: string) {
  if (href.startsWith("#") || /^\/(?!\/)/.test(href)) return !/[\s\\]/.test(href);
  try {
    const url = new URL(href);
    return ["http:", "https:", "mailto:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

export function ToolDialog({ panel, editor, close, canUpload, upload, insertAsset, author, commentRange }:
  { panel: ToolPanel; editor: Editor; close: () => void; author: CommentAuthor; commentRange?: CommentRange; canUpload: boolean; upload: (file: File) => void; insertAsset: (asset: MediaAsset) => void }) {
  if (panel === "inlineMath" || panel === "mathBlock" || panel === "footnote" || panel === "editorComment") {
    return <AnnotationDialog panel={panel} editor={editor} close={close} author={author} commentRange={commentRange} />;
  }
  return <ExistingToolDialog panel={panel} editor={editor} close={close} canUpload={canUpload} upload={upload} insertAsset={insertAsset} />;
}

function ExistingToolDialog({ panel, editor, close, canUpload, upload, insertAsset }:
  { panel: keyof typeof labels; editor: Editor; close: () => void; canUpload: boolean; upload: (file: File) => void; insertAsset: (asset: MediaAsset) => void }) {
  const link = editor.getAttributes("link");
  const code = editor.getAttributes("codeBlock");
  const selectedText = editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, " ");
  const external = panel === "external-link";
  const isLink = panel === "link" || external;
  const [href, setHref] = useState(typeof link.href === "string" && (!external || /^https?:\/\//i.test(link.href)) ? link.href : "");
  const [text, setText] = useState(selectedText);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState("");
  const [title, description] = labels[panel];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (isLink) {
      const value = href.trim();
      if (!validLink(value) || (external && (!/^https?:\/\//i.test(value) || /[\s\\]/.test(value)))) {
        setError(external ? "Masukkan URL HTTP atau HTTPS yang valid." : "Masukkan URL yang valid.");
        return;
      }
      const attrs = {
        href: external ? new URL(value).href : value, target: form.has("newTab") ? "_blank" : null,
        rel: ["noopener", "noreferrer", ...(form.has("nofollow") ? ["nofollow"] : []), ...(form.has("sponsored") ? ["sponsored"] : [])].join(" "),
      };
      const chain = editor.chain().focus();
      if (!external) chain.extendMarkRange("link");
      if (!selectedText || text !== selectedText) chain.insertContent({ type: "text", text: text || value, marks: [{ type: "link", attrs }] }).run();
      else chain.setLink(attrs).run();
    } else if (panel === "code") {
      const highlightLines = formText(form, "lines").replace(/[{}]/g, "");
      if (highlightLines && !/^\d+(?:-\d+)?(?:\s*,\s*\d+(?:-\d+)?)*$/.test(highlightLines)) {
        setError("Gunakan format seperti 3,5-7.");
        return;
      }
      const language = codeLanguage(formText(form, "language") || "text");
      if (!language) { setError("Masukkan nama bahasa yang valid."); return; }
      editor.chain().focus().setCodeBlock({ language })
        .updateAttributes("codeBlock", { filename: formText(form, "filename"), lineNumbers: form.has("numbers"), highlightLines }).run();
    } else if (panel === "embed") {
      const src = videoSource(formText(form, "src").trim());
      if (!src) { setError("Gunakan URL HTTPS YouTube, Vimeo, MP4, WebM, atau OGV yang valid."); return; }
      editor.chain().focus().insertContent({
        type: "onlineEmbed", attrs: { src, ratio: formText(form, "ratio"), width: Number(formText(form, "size")), align: "left" },
      }).run();
    } else if (panel === "pdf") {
      const src = pdfLinkInput.safeParse(formText(form, "src")).data;
      if (!src) { setError("Gunakan URL HTTPS dokumen PDF yang valid."); return; }
      insertPdf(editor, { src });
    } else if (panel === "audio") {
      const src = audioSource(formText(form, "src").trim());
      if (!src) { setError("Gunakan URL HTTPS audio yang valid."); return; }
      editor.chain().focus().insertContent({ type: "audioPlayer", attrs: { src } }).run();
    }
    close();
  }

  if (picker && (panel === "image" || panel === "video" || panel === "audio" || panel === "pdf")) {
    return <MediaPicker open kind={panel === "pdf" ? "file" : panel} onOpenChange={(open) => { if (!open) close(); }}
      onSelect={(asset) => { insertAsset(asset); close(); }} />;
  }

  return <Modal title={title} description={description} open onOpenChange={(open) => { if (!open) close(); }}
    titleAside={(panel === "audio" || panel === "image" || panel === "video") &&
      <ToolbarControl className="min-h-6 min-w-6" label={supportedFormats[panel]}>
      <span aria-hidden="true" className="grid size-4 place-items-center rounded-full border border-current text-[10px]">i</span>
    </ToolbarControl>}>
    {(panel === "image" || panel === "video") ? <div className="space-y-3">
      {canUpload && <label className="block">File dari perangkat<input type="file" className={field}
        accept={panel === "image" ? imageFileAccept : videoFileAccept} onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) { upload(file); close(); }
        }} /></label>}
      <Button variant="outline" onClick={() => setPicker(true)}>
        {panel === "image" ? "Pilih gambar dari pustaka" : "Pilih video dari pustaka"}
      </Button>
    </div> : <form method="post" onSubmit={submit} className="space-y-3">
      {isLink && <>
        {!external && <PostLookup label="Cari artikel internal" published onPick={(item) => { setHref("/p/" + item.permalink); if (!text) setText(item.title); }} />}
        <label className="block">URL tautan<input className={field} required value={href} onChange={(e) => setHref(e.target.value)} maxLength={2048} /></label>
        <label className="block">Teks tautan<input className={field} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="flex flex-wrap gap-3">
          <label><input type="checkbox" name="newTab" defaultChecked={link.target === "_blank"} /> Buka di tab baru</label>
          <label><input type="checkbox" name="nofollow" defaultChecked={String(link.rel ?? "").includes("nofollow")} /> Nofollow</label>
          <label><input type="checkbox" name="sponsored" defaultChecked={String(link.rel ?? "").includes("sponsored")} /> Sponsored</label>
        </div>
        {!external && link.href && <Button variant="outline" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); close(); }}>Hapus tautan</Button>}
      </>}
      {panel === "code" && <>
        <label className="block">Bahasa kode<input className={field} name="language" list="article-code-languages" defaultValue={code.language ?? ""} maxLength={40} /></label>
        <datalist id="article-code-languages">{codeLanguages.map(([value]) =>
          <option key={value} value={value} />)}</datalist>
        <label className="block">Nama file<input className={field} name="filename" defaultValue={code.filename ?? ""} maxLength={100} /></label>
        <label className="block">Sorot baris<input className={field} name="lines" placeholder="3,5-7" defaultValue={code.highlightLines ?? ""} maxLength={100} /></label>
        <label className="block"><input type="checkbox" name="numbers" defaultChecked={code.lineNumbers === true} /> Tampilkan nomor baris</label>
      </>}
      {panel === "embed" && <>
        <label className="block">URL video<input className={field} name="src" type="url" required maxLength={2048} /></label>
        <label className="block">Rasio<SingleSelect className="mt-1 block min-w-0" name="ratio">
          <option value="16/9">16:9</option><option value="4/3">4:3</option><option value="9/16">9:16</option>
        </SingleSelect></label>
        <label className="block">Ukuran embed<SingleSelect className="mt-1 block min-w-0" name="size">
          <option value="100">Penuh 100%</option><option value="75">Sedang 75%</option><option value="50">Kecil 50%</option>
        </SingleSelect></label>
      </>}
      {panel === "pdf" && <>
        {canUpload && <label className="block">File PDF dari perangkat<input type="file" className={field} accept="application/pdf,.pdf"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) { upload(file); close(); }
          }} /></label>}
        <Button variant="outline" onClick={() => setPicker(true)}>Pilih PDF dari pustaka</Button>
        <label className="block">URL PDF<input name="src" type="url" className={field} required maxLength={2048} placeholder="https://" /></label>
      </>}
      {panel === "audio" && <>
        {canUpload && <label className="block">File audio dari perangkat<input type="file" className={field} accept={audioFileAccept}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) { upload(file); close(); }
          }} /></label>}
        <Button variant="outline" onClick={() => setPicker(true)}>Pilih audio dari pustaka</Button>
        <label className="block">URL audio<input name="src" type="url" className={field} required maxLength={2048} placeholder="https://" /></label>
      </>}
      {error && <p role="alert">{error}</p>}
      {panel === "audio" ? <ToolbarControl label="Sisipkan URL audio" type="submit" variant="default" text>Sisipkan URL audio</ToolbarControl>
        : <Button type="submit">{isLink ? "Simpan tautan" : panel === "pdf" ? "Sisipkan URL PDF" : "Sisipkan"}</Button>}
    </form>}
  </Modal>;
}
