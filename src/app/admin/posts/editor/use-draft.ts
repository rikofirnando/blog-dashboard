"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { slug } from "@/lib/article-input";
import { ApiError, request } from "../../client";
import { articleDraft, localDate, nextSaveDelay, type Draft, type Saved } from "./model";
import { loadBackup, storeBackup, type Backup } from "./offline";

const endpoint = "/api/admin/posts";
function path(id: string) { return endpoint + "/" + id; }
function tabId() {
  const previous = sessionStorage.getItem("blog-riko-editor-tab");
  if (previous) return previous;
  const next = crypto.randomUUID();
  sessionStorage.setItem("blog-riko-editor-tab", next);
  return next;
}

export function useDraft(actorId: string, initial: Saved | undefined, allowAny: boolean) {
  const [draft, setDraft] = useState(() => articleDraft(initial, allowAny));
  const [saved, setSaved] = useState(initial);
  const [publishedOn, setPublishedOn] = useState(() => localDate(initial?.publishedAt));
  const [message, setMessage] = useState(initial ? "Tersimpan" : "Draf baru");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [ready, setReady] = useState(false);
  const [reset, setReset] = useState(0);
  const box = useRef({
    draft, saved: initial, publishedOn, clientId: "", rootKey: "", key: "",
    first: 0, last: 0, sequence: 0, pending: false, conflict: false, revision: initial?.version,
    flight: undefined as Promise<Saved | undefined> | undefined,
    retry: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  const backup = useCallback(async () => {
    const current = box.current;
    if (!current.key || !current.pending) return;
    const value: Backup = {
      draft: current.draft, version: current.revision, postId: current.saved?.id,
      clientId: current.clientId, publishedOn: current.publishedOn, changedAt: current.last,
    };
    await storeBackup(current.key, value).catch(() => {
      setMessage("Cadangan lokal tidak tersedia. Biarkan tab terbuka.");
    });
  }, []);

  const mark = useCallback(() => {
    const current = box.current;
    const now = Date.now();
    if (!current.pending) current.first = now;
    current.last = now;
    current.sequence++;
    current.pending = true;
    setDirty(true);
    if (!current.conflict) setMessage(navigator.onLine ? "Perubahan belum tersimpan" : "Offline · disimpan di perangkat");
    void backup();
  }, [backup]);

  const edit = useCallback((fields: Partial<Draft>) => {
    const current = box.current;
    current.draft = { ...current.draft, ...fields };
    setDraft(current.draft);
    mark();
  }, [mark]);

  const date = useCallback((value: string) => {
    box.current.publishedOn = value;
    setPublishedOn(value);
    mark();
  }, [mark]);

  const accept = useCallback((row: Saved, replaceDocument: boolean) => {
    const current = box.current;
    clearTimeout(current.retry);
    current.retry = undefined;
    current.saved = row;
    current.revision = row.version;
    current.conflict = false;
    current.pending = false;
    setSaved(row);
    setConflict(false);
    setDirty(false);
    const old = current.key;
    current.key = current.rootKey + row.id;
    if (old) void storeBackup(old, undefined).catch(() => {});
    if (current.key !== old) void storeBackup(current.key, undefined).catch(() => {});
    if (replaceDocument) {
      current.draft = articleDraft(row, allowAny);
      current.publishedOn = localDate(row.publishedAt);
      setDraft(current.draft);
      setPublishedOn(current.publishedOn);
      setReset((number) => number + 1);
    }
    if (window.location.pathname.endsWith("/new")) window.history.replaceState(null, "", "/admin/posts/" + row.id);
    setMessage(`Tersimpan ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}`);
  }, [allowAny]);

  const save = useCallback(async function send(reason: "autosave" | "update" = "autosave"): Promise<Saved | undefined> {
    const current = box.current;
    if (current.flight) return current.flight;
    if (current.conflict) return;
    if (!current.pending && current.saved) return current.saved;
    if (!current.draft.title.trim()) {
      setMessage("Isi judul untuk menyimpan draf.");
      return;
    }
    if (!navigator.onLine) {
      setMessage("Offline · disimpan di perangkat");
      await backup();
      return;
    }
    clearTimeout(current.retry);
    current.retry = undefined;
    const { sequence, draft: snapshot } = current;
    const id = current.saved?.id;
    const previousKey = current.key;
    const permalink = snapshot.permalinkMode === "custom" ? slug.safeParse(snapshot.permalink.trim()) : undefined;
    if (permalink && !permalink.success) {
      setMessage("Isi permalink kustom dengan huruf kecil, angka, atau tanda hubung.");
      return;
    }
    const payload = {
      ...snapshot, permalink: permalink?.data,
      tags: snapshot.tags.map((tag) => tag.id ? { id: tag.id } : { name: tag.name }),
    };
    setSaving(true);
    setMessage("Menyimpan…");
    current.flight = request<Saved>(id ? path(id) : endpoint, id ? "PATCH" : "POST",
      id ? { ...payload, version: current.revision, reason } : { ...payload, draftId: current.clientId })
      .then((row) => {
        if (sequence === current.sequence) {
          // Keep the mounted editor selection and apply normalized settings.
          accept(row, false);
          current.draft = { ...current.draft, permalink: row.permalink, permalinkMode: row.permalinkMode, categoryId: row.categoryId, tags: row.tags };
          setDraft(current.draft);
        } else {
          current.saved = row;
          current.revision = row.version;
          current.key = current.rootKey + row.id;
          current.first = Date.now();
          setSaved(row);
          setMessage("Perubahan belum tersimpan");
          if (window.location.pathname.endsWith("/new")) window.history.replaceState(null, "", "/admin/posts/" + row.id);
          void backup().then(() => {
            if (previousKey !== current.key) void storeBackup(previousKey, undefined).catch(() => {});
          });
        }
        return row;
      })
      .catch((error: Error) => {
        if (error instanceof ApiError && error.status === 409 && ["VERSION_CONFLICT", "DRAFT_EXISTS"].includes(error.code)) {
          current.conflict = true;
          setConflict(true);
          setMessage("Perubahan lokal menunggu penyelesaian konflik.");
        } else if (!(error instanceof ApiError) || error.status >= 500 || error.status === 429) {
          setMessage(navigator.onLine ? "Gagal menyimpan, mencoba lagi…" : "Offline · disimpan di perangkat");
          current.retry = setTimeout(() => void send(), 5000);
        } else setMessage(error.message);
        void backup();
        return undefined;
      })
      .finally(() => {
        current.flight = undefined;
        setSaving(false);
      });
    return current.flight;
  }, [accept, backup]);

  useEffect(() => {
    let active = true;
    let debounce: ReturnType<typeof setTimeout>;
    const current = box.current;
    const start = async () => {
      let tab: string;
      try { tab = tabId(); } catch { tab = crypto.randomUUID(); }
      const root = `${actorId}:${tab}:`;
      current.rootKey = root;
      current.key = root + (initial?.id ?? "new");
      current.clientId = crypto.randomUUID();
      const offline = await loadBackup(current.key).catch(() => undefined);
      if (!active) return;
      if (offline && current.sequence === 0) {
        current.clientId = offline.clientId;
        current.draft = {
          ...offline.draft,
          permalinkMode: offline.draft.permalinkMode ?? current.saved?.permalinkMode ?? (offline.draft.permalink ? "custom" : "automatic"),
        };
        current.publishedOn = offline.publishedOn;
        current.revision = offline.version;
        if (!current.saved && offline.postId) {
          current.saved = await request<Saved>(path(offline.postId)).catch(() => undefined);
          if (!active) return;
        }
        current.conflict = !!current.saved && current.saved.version !== offline.version;
        current.first = Date.now();
        current.last = current.first;
        current.pending = true;
        setDraft(current.draft);
        setSaved(current.saved);
        setPublishedOn(current.publishedOn);
        setDirty(true);
        setConflict(current.conflict);
        setReset((value) => value + 1);
        setMessage(current.conflict ? "Draf lokal berbeda dari versi terbaru." : "Cadangan lokal dipulihkan");
        if (!current.conflict) debounce = setTimeout(() => void save(), navigator.onLine ? 0 : 3000);
      }
      setReady(true);
    };
    void start();
    const reconnect = () => { if (box.current.pending) void save(); };
    const disconnect = () => {
      if (box.current.pending) { setMessage("Offline · disimpan di perangkat"); void backup(); }
    };
    function leave(event: BeforeUnloadEvent) {
      if (box.current.pending || box.current.flight) { event.preventDefault(); event.returnValue = ""; }
    }
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    window.addEventListener("beforeunload", leave);
    return () => {
      active = false;
      clearTimeout(debounce);
      clearTimeout(current.retry);
    current.retry = undefined;
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("beforeunload", leave);
    };
  }, [actorId, initial?.id, backup, save]);

  useEffect(() => {
    if (!ready || !dirty || saving || conflict) return;
    const current = box.current;
    if (current.retry || !navigator.onLine) return;
    const timer = setTimeout(() => void save(), nextSaveDelay(current.first, current.last, Date.now()));
    return () => clearTimeout(timer);
  }, [ready, draft, publishedOn, dirty, saving, conflict, save]);

  const flush = useCallback(async () => {
    const current = box.current;
    if (current.flight) {
      if (!await current.flight) return;
    }
    return save("update");
  }, [save]);

  async function resolve(overwrite: boolean) {
    const current = box.current;
    if (overwrite && !allowAny) return;
    try {
      const id = current.saved?.id ?? current.clientId;
      const latest = await request<Saved>(path(id));
      if (!overwrite) {
        accept(latest, true);
        return;
      }
      current.saved = latest;
      current.revision = latest.version;
      current.conflict = false;
      setSaved(latest);
      setConflict(false);
      await save("update");
    } catch (error) { setMessage((error as Error).message); }
  }

  function conflictNow() {
    box.current.conflict = true;
    setConflict(true);
    setMessage("Versi artikel berubah. Pilih versi yang akan dipakai.");
    void backup();
  }
  return { draft, saved, publishedOn, edit, date, message, setMessage, saving, dirty, conflict, conflictNow,
    ready, reset, save: flush, resolve, accept };
}
