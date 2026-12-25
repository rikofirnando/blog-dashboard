"use client";
import { SingleSelect } from "@/components/ui/single-select";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import type { PreviewArticle, PreviewMode } from "@/lib/preview-input";
import { socialScheduleInput, type SocialFormat } from "@/lib/scheduler-input";
import type { PreviewMessage } from "@/components/preview/frame";
import { ApiError, field, request } from "../../client";
import type { Draft } from "./model";
import { renderPreview } from "./preview-actions";

const modes: Record<PreviewMode, string> = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobile", email: "Email", social: "Social" };
const frames = { desktop: [1280, 840], tablet: [768, 1024], mobile: [375, 812], email: [600, 790], social: [960, 920] } as const;

export function PreviewStudio({ draft, id, share, close, canPublish }:
  { draft: Draft; id?: string; share: () => Promise<string | undefined>; close: () => void; canPublish: boolean }) {
  const [mode, setMode] = useState<PreviewMode>("desktop");
  const [locale, language] = useState(draft.language);
  const [theme, changeTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && getComputedStyle(document.documentElement).colorScheme === "dark" ? "dark" : "light");
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => changeTheme(root.dataset.theme === "dark" ? "dark" : "light");
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    changeTheme(next);
    try { localStorage.setItem("theme", next); } catch {}
  }
  const [rotated, rotate] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [size, measure] = useState(0);
  const [data, update] = useState<PreviewArticle>();
  const [error, fail] = useState("");
  const [sharing, setSharing] = useState(false);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const iframe = useRef<HTMLIFrameElement>(null);
  const [outer, setOuter] = useState<HTMLDivElement | null>(null);
  const socialPending = useRef(false);
  const storyFormat = useRef<SocialFormat>("post");
  const payload = useMemo(() => ({
    id, title: draft.title, permalink: draft.permalink, language: draft.language, uiLanguage: locale, contentJson: draft.contentJson,
    categoryId: draft.categoryId, coverMediaId: draft.coverMediaId, coverAlt: draft.coverAlt, seoTitle: draft.seoTitle, metaDescription: draft.metaDescription,
  }), [id, locale, draft.title, draft.permalink, draft.language, draft.contentJson, draft.categoryId, draft.coverMediaId, draft.coverAlt, draft.seoTitle, draft.metaDescription]);
  const en = locale === "en";

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      renderPreview(JSON.stringify(payload)).then((article) => { if (active) { update(article); fail(""); } })
        .catch(() => { if (active) fail("Preview belum dapat dirender. Periksa permalink dan isi artikel."); });
    }, 325);
    return () => { active = false; clearTimeout(timer); };
  }, [payload]);
  useEffect(() => {
    if (!outer) return;
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width));
    observer.observe(outer);
    return () => observer.disconnect();
  }, [outer]);
  useEffect(() => {
    if (!data) return;
    const message: PreviewMessage = { type: "article-preview", data, mode, theme, locale, canShareSocial: canPublish, socialFormat: storyFormat.current };
    const send = () => iframe.current?.contentWindow?.postMessage(message, window.location.origin);
    const ready = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === iframe.current?.contentWindow && event.data === "article-preview-ready") send();
    };
    window.addEventListener("message", ready);
    send();
    return () => window.removeEventListener("message", ready);
  }, [data, mode, theme, locale, canPublish]);

  useEffect(() => {
    async function submit(event: MessageEvent) {
      const previewWindow = iframe.current?.contentWindow;
      if (!previewWindow || event.source !== previewWindow || event.origin !== window.location.origin) return;
      if (event.data === "article-preview-close") { close(); return; }
      if (event.data?.type === "article-social-format") { storyFormat.current = event.data.format === "story" ? "story" : "post"; return; }
      if (!canPublish || mode !== "social" || event.data?.type !== "article-social-submit") return;
      const reply = (ok: boolean, message: string) => previewWindow.postMessage({ type: "article-social-result", ok, message }, window.location.origin);
      if (socialPending.current) {
        reply(false, en ? "A social post is already being queued." : "Posting sosial sedang dimasukkan ke antrean.");
        return;
      }
      const parsed = socialScheduleInput.safeParse({ ...event.data, postId: id });
      if (!parsed.success) {
        reply(false, id ? en ? "Check the selected platforms and time." : "Periksa platform dan waktu yang dipilih."
          : en ? "Save and publish the article before scheduling a social post." : "Simpan dan terbitkan artikel sebelum menjadwalkan posting sosial.");
        return;
      }
      socialPending.current = true;
      try {
        await request("/api/admin/scheduler/social", "POST", parsed.data);
        reply(true, parsed.data.date ? en ? "Social post scheduled." : "Posting sosial dijadwalkan."
          : en ? "Social post queued." : "Posting sosial masuk antrean.");
      } catch (error) {
        const code = error instanceof ApiError ? error.code : "";
        const messages: Record<string, string> = {
          SOCIAL_WEBHOOK_UNAVAILABLE: en ? "The social posting webhook is unavailable." : "Webhook posting sosial belum dikonfigurasi.",
          SCHEDULER_PUBLISHED_REQUIRED: en ? "Publish the article before the social post is due." : "Artikel harus sudah terbit pada waktu posting sosial.",
          SCHEDULE_MUST_BE_FUTURE: en ? "Choose a future time (WIB)." : "Pilih jadwal setelah waktu sekarang (WIB).",
        };
        reply(false, messages[code] ?? (en ? "Could not queue the social post." : "Posting sosial belum dapat dimasukkan ke antrean."));
      } finally { socialPending.current = false; }
    }
    window.addEventListener("message", submit);
    return () => window.removeEventListener("message", submit);
  }, [canPublish, close, en, id, mode]);

  const rotatable = mode === "tablet" || mode === "mobile";
  const [w, h] = frames[mode];
  const width = rotatable && rotated ? h : w;
  const height = rotatable && rotated ? w : h;
  const scale = Math.min((size || width) / width, 1) * zoom / 100;

  async function makeLink() {
    setSharing(true);
    setCopied(false);
    try {
      const created = await share();
      if (created) { setLink(created); fail(""); }
      else fail(en ? "Save the article to create a link." : "Simpan artikel untuk membuat tautan.");
    } catch { fail(en ? "Could not create the preview link." : "Tautan preview belum dapat dibuat."); }
    finally { setSharing(false); }
  }
  function openPreview() {
    if (!data) return;
    const key = crypto.randomUUID();
    const channel = new BroadcastChannel("blog-preview-" + key);
    const timeout = window.setTimeout(() => channel.close(), 30_000);
    channel.onmessage = (event) => {
      if (event.data !== "article-preview-ready") return;
      channel.postMessage({ type: "article-preview", data, mode, theme, locale, viewport: { width, height, zoom },
        socialFormat: storyFormat.current } satisfies PreviewMessage);
      clearTimeout(timeout);
      channel.close();
    };
    window.open("/preview/studio?channel=" + key, "_blank", "noopener,noreferrer");
  }

  return <Modal title="Preview" description={en ? "Article preview" : "Pratinjau artikel"} wide open onOpenChange={(open) => { if (!open) close(); }}>
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(modes).map(([value, label]) => <Button key={value} aria-pressed={mode === value}
          variant={mode === value ? "default" : "outline"} onClick={() => setMode(value as PreviewMode)}>{label}</Button>)}
        <Button variant="outline" onClick={toggleTheme}>{theme === "light" ? "Dark" : "Light"}</Button>
        <label className="flex items-center gap-2 text-sm">
          Zoom <SingleSelect size="sm" className="inline-block min-w-0 max-w-full" value={zoom} onValueChange={nextValue => setZoom(Number(nextValue))}>
            <option value={100}>100%</option><option value={85}>85%</option><option value={70}>70%</option><option value={55}>55%</option>
          </SingleSelect>
        </label>
        <label className="flex items-center gap-2 text-sm">{en ? "Language" : "Bahasa preview"}
          <SingleSelect aria-label="Bahasa preview" size="sm" className="inline-block min-w-0 max-w-full" value={locale} onValueChange={nextValue => language(nextValue === "en" ? "en" : "id")}>
            <option value="id">ID</option><option value="en">EN</option>
          </SingleSelect>
        </label>
        <Button variant="ghost" className={rotatable ? undefined : "invisible"} disabled={!rotatable} onClick={() => rotate(!rotated)}>{en ? "Rotate" : "Rotasi"}</Button>
        <Button variant="outline" disabled={sharing} onClick={() => void makeLink()}>{en ? "Share preview" : "Bagikan preview"}</Button>
        <Button variant="outline" disabled={!data} onClick={openPreview}>{en ? "Open Preview" : "Buka Preview"}</Button>
      </div>
      {link && <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[min(100%,18rem)] flex-1 text-sm">
          {en ? "Link valid for 7 days" : "Tautan berlaku 7 hari"}<input className={field} value={link} readOnly onFocus={(event) => event.currentTarget.select()} />
        </label>
        <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true), () => setCopied(false))}>
          {copied ? en ? "Copied" : "Tersalin" : en ? "Copy" : "Salin"}
        </Button>
      </div>}
      {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
      <div ref={setOuter} data-preview-viewport className="h-[64dvh] w-full overflow-auto overscroll-contain rounded-md border border-rule bg-paper [scrollbar-gutter:stable_both-edges] motion-safe:scroll-smooth">
        <div className="flex min-h-full items-center justify-center">
          <div className="relative shrink-0 overflow-hidden" style={{ width: width * scale, height: height * scale }}>
            <iframe ref={iframe} src="/preview/studio" title="Live preview artikel" width={width} height={height} allowFullScreen
              style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }}
              className="absolute left-0 top-0 block bg-card" />
          </div>
        </div>
      </div>
    </div>
  </Modal>;
}
