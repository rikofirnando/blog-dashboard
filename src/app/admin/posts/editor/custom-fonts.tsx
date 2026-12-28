"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { fontStack, recommendedFonts } from "@/editor/appearance";
import { field } from "../../client";
import { ToolbarPicker } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

type LocalFont = { id: string; name: string; bytes: ArrayBuffer };
const registered = new Map<string, FontFace>();
const fontExtension = /\.(ttf|otf|woff2?)$/i;
const systemFonts = new Set(["Georgia", "Times New Roman", "Courier New"]);

let connection: Promise<IDBDatabase> | undefined;
function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("blog-dashboard-editor-fonts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("fonts", { keyPath: "id" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  }).catch((error) => { connection = undefined; throw error; });
  return connection;
}

async function readFonts(): Promise<LocalFont[]> {
  const store = (await database()).transaction("fonts", "readonly").objectStore("fonts");
  return new Promise((resolve, reject) => {
    const read = store.getAll();
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  });
}

async function saveFont(operation: LocalFont | string) {
  const transaction = (await database()).transaction("fonts", "readwrite");
  const store = transaction.objectStore("fonts");
  if (typeof operation === "string") store.delete(operation);
  else store.put(operation);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

async function fontFace(font: LocalFont) {
  return new FontFace(font.id, font.bytes).load();
}

function register(id: string, face: FontFace) {
  if (registered.has(id)) return;
  registered.set(id, face);
  document.fonts.add(face);
}

function fontSignature(data: ArrayBuffer, extension: string) {
  const bytes = new Uint8Array(data, 0, Math.min(4, data.byteLength));
  const signature = String.fromCharCode(...bytes);
  return extension === "woff" ? signature === "wOFF" : extension === "woff2" ? signature === "wOF2"
    : extension === "otf" ? signature === "OTTO"
    : signature === "\x00\x01\x00\x00" || signature === "true";
}

export function EditorFontPicker({ value, change, disabled }: {
  value: string; change: (value: string) => void; disabled?: boolean;
}) {
  const [fonts, setFonts] = useState<LocalFont[]>([]);
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [inputVersion, resetInput] = useState(0);

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?" + recommendedFonts.filter(([name]) => !systemFonts.has(name))
      .map(([name]) => "family=" + encodeURIComponent(name).replace(/%20/g, "+")).join("&") + "&display=swap";
    document.head.append(link);
    let mounted = true;
    void readFonts().then(async (stored) => {
      const loaded = await Promise.allSettled(stored.map((font) => registered.has(font.id)
        ? Promise.resolve() : fontFace(font).then((face) => register(font.id, face))));
      if (mounted) {
        setFonts(stored);
        if (loaded.some((result) => result.status === "rejected")) setErrors(["Sebagian font tersimpan tidak dapat dimuat."]);
      }
    }).catch(() => { if (mounted) setErrors(["Penyimpanan font browser tidak dapat dibuka."]); });
    return () => { mounted = false; link.remove(); };
  }, []);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !files.length) return;
    setBusy(true);
    const failures: string[] = [];
    const added: LocalFont[] = [];
    for (const file of files) {
      try {
        const match = fontExtension.exec(file.name);
        if (!match || !file.size || file.size > 10_000_000) throw new Error();
        const bytes = await file.arrayBuffer();
        if (!fontSignature(bytes, match[1].toLowerCase())) throw new Error();
        const name = file.name.slice(0, -match[0].length).trim().slice(0, 80) || "Font kustom";
        const id = "local-font-" + crypto.randomUUID().replace(/-/g, "");
        const font = { id, name, bytes };
        const face = await fontFace(font);
        await saveFont(font);
        register(id, face);
        added.push(font);
      } catch { failures.push("Gagal memuat atau menyimpan " + file.name + "."); }
    }
    setFonts((current) => [...current, ...added]);
    setFiles([]);
    resetInput((version) => version + 1);
    setErrors(failures);
    setBusy(false);
  }

  async function remove(id: string) {
    setBusy(true);
    setErrors([]);
    try {
      await saveFont(id);
      const face = registered.get(id);
      if (face) document.fonts.delete(face);
      registered.delete(id);
      setFonts((current) => current.filter((font) => font.id !== id));
    } catch { setErrors(["Font tidak dapat dihapus."]); }
    finally { setBusy(false); }
  }

  const name = fonts.find(({ id }) => id === value)?.name ??
    (recommendedFonts.find(([name]) => name === value)?.[0] || (value === "serif" ? "Serif" : value === "mono" ? "Monospace" : "Font"));
  return <>
    <ToolbarPicker label="Jenis huruf" surface text active={!!value && value !== "default"} value={value === "default" ? "" : value}
      change={(next) => { if (next === "manage") setOpen(true); else change(next); }}
      options={[
        { value: "", label: "Font default" },
        ...recommendedFonts.map(([label]) => ({ value: label, label, style: { fontFamily: fontStack(label) } })),
        ...(value === "serif" || value === "mono" ? [{ value, label: name, style: { fontFamily: fontStack(value) } }] : []),
        ...fonts.map(({ id, name: label }) => ({ value: id, label, style: { fontFamily: fontStack(id) } })),
        { value: "manage", label: "Kelola Font", preview: <ToolbarIcon name="fontManage" /> },
      ]}><span className="max-w-28 truncate">{name}</span></ToolbarPicker>
    {open && <Modal title="Kelola Font" description="Font kustom tersimpan di browser ini." open dismissible={!busy}
      onOpenChange={(next) => { if (!next) setOpen(false); }}>
      <form className="space-y-3" onSubmit={(event) => void upload(event)}>
        <label className="block">File font<input key={inputVersion} type="file" multiple disabled={busy}
          accept=".ttf,.otf,.woff,.woff2" className={field} onChange={(event) => setFiles(Array.from(event.currentTarget.files ?? []))} /></label>
        <p className="text-sm text-muted">TTF, OTF, WOFF, atau WOFF2. Maksimal 10 MB per file.</p>
        <Button type="submit" disabled={disabled || busy || !files.length}>{busy ? "Memproses…" : "Unggah font"}</Button>
      </form>
      {!!errors.length && <ul role="alert" className="mt-3 list-inside list-disc text-sm">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
      {!!fonts.length && <ul aria-label="Font kustom" className="mt-4 divide-y divide-rule border-t border-rule">
        {fonts.map(({ id, name }) => <li key={id} className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0 truncate" style={{ fontFamily: fontStack(id) }}>{name}</span>
          <Button variant="ghost" disabled={busy} aria-label={"Hapus font " + name} onClick={() => void remove(id)}>Hapus</Button>
        </li>)}
      </ul>}
    </Modal>}
  </>;
}
