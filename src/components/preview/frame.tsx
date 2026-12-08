"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { siFacebook, siInstagram, siThreads, siX } from "simple-icons";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { socialPlatforms, type SocialFormat, type SocialPlatform } from "@/lib/scheduler-input";
import type { PreviewArticle, PreviewMode } from "@/lib/preview-input";
import { ArticleView } from "../article/presentation";

export type PreviewMessage = {
  type: "article-preview"; data: PreviewArticle; mode: PreviewMode; theme: "light" | "dark"; locale: "id" | "en"; canShareSocial?: boolean;
  viewport?: { width: number; height: number; zoom: number }; socialFormat?: SocialFormat;
};

function limit(text: string, max: number) {
  const characters = Array.from(text);
  return characters.length > max ? characters.slice(0, max - 1).join("") + "…" : text;
}
const networks = Object.entries(socialPlatforms) as [SocialPlatform, string][];
const limits: Partial<Record<SocialPlatform, [number, number]>> = {
  facebook: [70, 140], instagram: [70, 2200], threads: [70, 500], x: [70, 280],
  whatsapp: [65, 110], telegram: [80, 150],
};
const platformIcons = { facebook: siFacebook, instagram: siInstagram, threads: siThreads, x: siX };
const socialField = "rounded-md border border-rule bg-card p-2";

function Social({ data, locale, canShareSocial, socialFormat }: Pick<PreviewMessage, "data" | "locale" | "canShareSocial" | "socialFormat">) {
  const en = locale === "en";
  const [selected, select] = useState<SocialPlatform[]>([]);
  const [format, setFormat] = useState<SocialFormat>(socialFormat ?? "post");
  const [scheduling, setScheduling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const all = selected.length === networks.length;

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== "article-social-result") return;
      setBusy(false);
      setResult({ ok: event.data.ok === true, message: String(event.data.message) });
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  function share(date?: string, time?: string) {
    setBusy(true);
    setResult(undefined);
    window.parent.postMessage({ type: "article-social-submit", platforms: selected, format, date, time }, window.location.origin);
  }

  function showFormat(format: SocialFormat) {
    setFormat(format);
    if (window.parent !== window) window.parent.postMessage({ type: "article-social-format", format }, window.location.origin);
  }

  const warnings = [
    Array.from(data.seoTitle).length > 60 && (en ? "The Search title can be truncated after 60 characters." : "Judul Search dapat terpotong setelah 60 karakter."),
    Array.from(data.description).length > 160 && (en ? "The Search description can be truncated after 160 characters." : "Deskripsi Search dapat terpotong setelah 160 karakter."),
    (!data.cover || (data.cover.width ?? 0) < 1200 || (data.cover.height ?? 0) < 630) &&
      (en ? "Cover missing or smaller than 1200 × 630 pixels." : "Sampul kosong atau lebih kecil dari 1200 × 630 piksel."),
  ].filter(Boolean);
  return <main className="mx-auto max-w-5xl space-y-5 p-5 sm:p-8">
    <section className="rounded-card border border-rule bg-card p-4">
      <h2 className="mb-2 font-bold">Google Search</h2>
      <p className="break-all text-xs text-muted">{data.url}</p>
      <p className="text-lg font-semibold text-accent">{limit(data.seoTitle, 60)}</p>
      <p className="text-sm text-muted">{limit(data.description, 160)}</p>
      {!!warnings.length && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--color-warning)]">
        {warnings.map((warning) => <li key={String(warning)}>{warning}</li>)}
      </ul>}
    </section>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={format === "post" ? "default" : "outline"} aria-pressed={format === "post"} onClick={() => showFormat("post")}>{en ? "Feed post" : "Mode Postingan"}</Button>
      <Button variant={format === "story" ? "default" : "outline"} aria-pressed={format === "story"} onClick={() => showFormat("story")}>{en ? "Story" : "Mode Story"}</Button>
      {canShareSocial && <>
        <Button variant="outline" aria-pressed={all} onClick={() => select(all ? [] : networks.map(([id]) => id))}>
          {all ? en ? "Clear selection" : "Batal Pilih Semua" : en ? "Select all" : "Pilih Semua"}
        </Button>
        <Button disabled={busy || !selected.length} onClick={() => share()}>{en ? "Share now" : "Bagikan Sekarang"}</Button>
        <Button variant="outline" disabled={busy || !selected.length} aria-expanded={scheduling} onClick={() => setScheduling(!scheduling)}>
          {en ? "Schedule social post" : "Jadwalkan Posting Sosial"}
        </Button>
      </>}
    </div>
    {canShareSocial && scheduling && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      share(String(values.get("date")), String(values.get("time")));
    }}>
      <label className="grid gap-1 text-sm">{en ? "Date" : "Tanggal"}<input type="date" name="date" className={socialField} required /></label>
      <label className="grid gap-1 text-sm">{en ? "Time (WIB)" : "Jam dan menit (WIB)"}<input type="time" name="time" className={socialField} required /></label>
      <Button type="submit" disabled={busy || !selected.length}>{en ? "Schedule" : "Jadwalkan"}</Button>
    </form>}
    {busy && <p role="status" className="text-sm text-muted">{en ? "Adding to queue…" : "Menambahkan ke antrean…"}</p>}
    {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm text-muted" : "text-sm text-[var(--color-danger)]"}>{result.message}</p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {networks.map(([id, name]) => {
        const [titleLimit, descLimit] = limits[id] ?? [70, 140];
        const icon = platformIcons[id as keyof typeof platformIcons];
        const metadata = <span className="flex items-center gap-2">
          {icon ? <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-current text-accent"><path d={icon.path} /></svg> : <Icon name="link" small />}
          {name}
        </span>;
        const length = Array.from(data.description).length;
        const truncated = length > descLimit || Array.from(data.seoTitle).length > titleLimit;
        return <section key={id} className="min-w-0 space-y-3 rounded-2xl border border-rule bg-card p-3">
          <h2 className="text-sm font-semibold">
            {canShareSocial ? <label className="flex min-h-8 cursor-pointer items-center gap-2">
              <input type="checkbox" checked={selected.includes(id)} onChange={(event) =>
                select(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />{metadata}
            </label> : metadata}
          </h2>
          <div data-story-card={format === "story" ? "" : undefined}
            className={`relative flex flex-col justify-end overflow-hidden rounded-xl bg-gradient-to-br from-[var(--color-hover)] to-[color-mix(in_srgb,var(--color-accent)_24%,var(--color-card))] ${format === "story" ? "aspect-[9/16]" : "aspect-[16/9]"}`}>
            {data.cover && <Image src={data.cover.url} alt={data.cover.alt} fill sizes="360px" unoptimized className="object-cover" />}
            {(!data.cover || format === "story") && <div className={`relative p-4 ${data.cover ? "m-3 rounded-xl border border-rule bg-card" : ""}`}>
              <p className="line-clamp-3 break-words font-display text-lg font-bold leading-tight">{data.title}</p>
              {format === "story" && <a href={data.url} target="_blank" rel="noopener noreferrer" className="mt-2 block text-sm font-semibold text-accent underline">
                {en ? "Read article" : "Buka artikel"}
              </a>}
            </div>}
          </div>
          {format === "post" && <div className="space-y-2 px-1 pb-1">
            <p className="break-words text-xs text-muted">{new URL(data.url).hostname} · {data.readingMinutes} {en ? "min read" : "menit baca"}</p>
            <p className="break-words font-display font-bold">{limit(data.seoTitle, titleLimit)}</p>
            <p className="break-words text-sm text-muted">{limit(data.description, descLimit)}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {data.category && <span className="rounded-full border border-rule bg-paper px-2.5 py-1 font-semibold text-accent">{data.category}</span>}
              <span title={en ? "Summary character count" : "Jumlah karakter ringkasan"}
                className={`ml-auto tabular-nums ${truncated ? "text-[var(--color-warning)]" : "text-muted"}`}>{length}/{descLimit}</span>
            </div>
            {truncated && <p className="text-xs text-[var(--color-warning)]">{en ? "Text can be truncated." : "Teks dapat terpotong."}</p>}
          </div>}
      </section>; })}
    </div>
  </main>;
}

function Newsletter({ data, theme }: Pick<PreviewMessage, "data" | "theme">) {
  const dark = theme === "dark";
  return <main style={{ backgroundColor: dark ? "#060d1a" : "#f8fafc", minHeight: "100vh", padding: "20px 0" }}>
    <table role="presentation" width={600} style={{ width: 600, maxWidth: "100%", margin: "auto",
      fontFamily: "Arial, sans-serif", backgroundColor: dark ? "#0d1829" : "#ffffff", color: dark ? "#f1f5f9" : "#0f172a" }}>
      <tbody><tr><td style={{ padding: 26 }}>
        <h1 style={{ margin: "0 0 16px", fontSize: 28 }}>{data.title}</h1>
        {data.cover && <Image src={new URL(data.cover.url, data.url).href} alt={data.cover.alt}
          width={data.cover.width ?? 600} height={data.cover.height ?? 315} unoptimized
          style={{ maxWidth: "100%", height: "auto", display: "block", margin: "0 0 20px" }} />}
        <div style={{ lineHeight: 1.6 }} dangerouslySetInnerHTML={{ __html: dark ? data.emailDarkHtml : data.emailHtml }} />
      </td></tr></tbody>
    </table>
  </main>;
}

function PreviewInTab({ state, viewport }: { state: PreviewMessage; viewport: NonNullable<PreviewMessage["viewport"]> }) {
  const iframe = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    function send(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== iframe.current?.contentWindow || event.data !== "article-preview-ready") return;
      iframe.current.contentWindow?.postMessage(state, window.location.origin);
    }
    window.addEventListener("message", send);
    return () => window.removeEventListener("message", send);
  }, [state]);
  return <main className="overflow-x-auto bg-paper">
    <iframe ref={iframe} src="/preview/studio" title="Live preview artikel" width={viewport.width} height={viewport.height} allowFullScreen
      style={{ zoom: viewport.zoom / 100 }} className="mx-auto block bg-card" />
  </main>;
}

export function PreviewFrame({ channel }: { channel?: string }) {
  const [state, setState] = useState<PreviewMessage>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const theme = root.dataset.theme === "dark" ? "dark" : "light";
      setState((current) => current && current.theme !== theme ? { ...current, theme } : current);
    });
    observer.observe(root, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const show = (message: PreviewMessage) => {
      document.documentElement.dataset.theme = message.theme;
      document.documentElement.lang = message.locale;
      setState(message);
    };
    if (channel && window.parent === window) {
      const bridge = new BroadcastChannel("blog-preview-" + channel);
      bridge.onmessage = ({ data }: MessageEvent<PreviewMessage | string>) => {
        if (data === "article-preview-error") setFailed(true);
        else if (typeof data !== "string" && data?.type === "article-preview") show(data);
      };
      bridge.postMessage("article-preview-ready");
      return () => bridge.close();
    }
    const receive = (event: MessageEvent<PreviewMessage>) => {
      if (window.parent === window || event.source !== window.parent || event.origin !== window.location.origin ||
        event.data?.type !== "article-preview") return;
      show(event.data);
    };
    window.addEventListener("message", receive);
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.fullscreenElement && !document.querySelector(".article-pdf-dialog[open]")) window.parent.postMessage("article-preview-close", window.location.origin);
    }
    if (window.parent !== window) {
      window.parent.postMessage("article-preview-ready", window.location.origin);
      window.addEventListener("keydown", escape);
    }
    return () => {
      window.removeEventListener("message", receive);
      window.removeEventListener("keydown", escape);
    };
  }, [channel]);
  if (!state) return channel ? <p role={failed ? "alert" : "status"} className="p-6 text-sm text-muted">
    {failed ? "Pratinjau belum dapat dimuat." : "Memuat pratinjau…"}
  </p> : null;
  if (channel && state.viewport) return <PreviewInTab state={state} viewport={state.viewport} />;
  if (state.mode === "email") return <Newsletter {...state} />;
  if (state.mode === "social") return <Social data={state.data} locale={state.locale} canShareSocial={state.canShareSocial} socialFormat={state.socialFormat} />;
  return <ArticleView data={state.data} locale={state.locale} />;
}
