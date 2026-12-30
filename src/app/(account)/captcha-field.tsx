"use client";

import { RefreshCw } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { button, field, request } from "../admin/client";
import type { CaptchaChallenge } from "@/lib/modern-auth";

type Turnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string; theme: string; size?: "compact"; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  remove: (widgetId: string) => void;
};

const widget = () => (window as Window & { turnstile?: Turnstile }).turnstile;

export function CaptchaField({ onReady, locale, feedback }: {
  onReady: (ready: boolean) => void;
  locale?: "id" | "en";
  feedback?: string;
}) {
  const [challenge, setChallenge] = useState<CaptchaChallenge>();
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<"load" | "turnstile">();
  const english = locale === "en";
  const imageLabel = english ? "Code in the image" : "Kode pada gambar";
  const refreshLabel = english ? "Load a new code" : "Muat kode baru";
  const [attempt, setAttempt] = useState(0);
  const [scriptReady, setScriptReady] = useState(false);
  const siteKey = challenge?.siteKey;
  const compactLayout = locale !== undefined;
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    request<CaptchaChallenge>("/api/auth/challenge").then((result) => {
      if (!active) return;
      setChallenge(result);
      onReady(!result.image && result.siteKey === undefined);
    }).catch(() => { if (active) setError("load"); });
    return () => { active = false; };
  }, [attempt, onReady]);

  useEffect(() => {
    const turnstile = scriptReady && widget();
    if (!siteKey || !turnstile || !container.current) return;
    const id = turnstile.render(container.current, {
      sitekey: siteKey, ...(compactLayout && container.current.clientWidth < 300 ? { size: "compact" as const } : {}), theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      callback: (token) => { setAnswer(token); onReady(true); },
      "expired-callback": () => { setAnswer(""); onReady(false); },
      "error-callback": () => { onReady(false); setError("turnstile"); },
    });
    return () => turnstile.remove(id);
  }, [siteKey, scriptReady, onReady, attempt, compactLayout]);

  function refresh() {
    onReady(false);
    setChallenge(undefined);
    setAnswer("");
    setError(undefined);
    setAttempt((value) => value + 1);
  }

  return <div className="space-y-2">
    <input type="hidden" name="ticket" value={challenge?.ticket ?? ""} />
    <input type="hidden" name="answer" value={answer} />
    {challenge?.image && locale && <div className="grid gap-2">
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={challenge.image} width="200" height="60" alt={english ? "Six-digit CAPTCHA challenge" : "Tantangan CAPTCHA berupa enam digit"} className="h-auto min-w-0 max-w-[calc(100%_-_3.25rem)] rounded-lg" />
        <button data-testid="auth-captcha-refresh-button" type="button" aria-label={refreshLabel} title={refreshLabel}
          className="grid size-11 shrink-0 place-items-center rounded-lg border border-ui-border-input hover:bg-ui-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-ring)]"
          onClick={refresh}><RefreshCw size={16} aria-hidden /></button>
      </div>
      <div>
        <label htmlFor="login-captcha" className="mb-1.5 block text-sm font-semibold">{imageLabel}</label>
        <input id="login-captcha" data-testid="auth-captcha-answer-input" inputMode="numeric" autoComplete="off"
          className="h-11 w-full rounded-lg border border-ui-border-input bg-ui-surface px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-ring)] aria-[invalid=true]:border-[var(--ui-danger)]"
          aria-invalid={!!feedback} aria-describedby={feedback ? "login-captcha-error" : undefined}
          value={answer} maxLength={6} required onChange={(event) => {
            setAnswer(event.target.value);
            onReady(/^\d{6}$/.test(event.target.value));
          }} />
      </div>
    </div>}
    {challenge?.image && !locale && <div className="space-y-2 rounded-lg border border-rule bg-paper p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={challenge.image} width="200" height="60" alt="Tantangan CAPTCHA berupa enam digit" className="rounded" />
      <div className="flex flex-wrap gap-2">
        <label className="min-w-0 flex-1 text-sm">Kode pada gambar<span className="relative block"><span className="pointer-events-none absolute left-3 top-3 text-muted"><Icon name="lock" small /></span><input data-testid="auth-captcha-answer-input" className={field + " pl-9"} inputMode="numeric" autoComplete="off"
          value={answer} maxLength={6} required onChange={(event) => {
            setAnswer(event.target.value);
            onReady(/^\d{6}$/.test(event.target.value));
          }} /></span></label>
        <button data-testid="auth-captcha-refresh-button" type="button" className={button + " inline-flex items-center gap-1 self-end"} onClick={refresh}><Icon name="refresh" small /> Kode baru</button>
      </div>
    </div>}
    {siteKey && <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setScriptReady(true)}
        onError={() => setError("turnstile")} />
      <div ref={container} className="max-w-full overflow-x-auto" />
    </>}
    {!challenge && !error && <p className="text-sm text-muted" role="status">{english ? "Loading security check…" : "Memuat verifikasi keamanan…"}</p>}
    {error && <div><p role="alert">{error === "load"
      ? english ? "Could not load the security check." : "Verifikasi keamanan belum dapat dimuat."
      : english ? "Could not load Turnstile verification." : "Verifikasi Turnstile gagal dimuat."}</p>
      <button type="button" className={button + (locale ? " min-h-11" : "")} onClick={refresh}>{english ? "Try again" : "Coba lagi"}</button></div>}
    {feedback && <p id="login-captcha-error" className="text-sm text-[var(--ui-danger)]">{feedback}</p>}
  </div>;
}
