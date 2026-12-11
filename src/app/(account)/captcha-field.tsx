"use client";

import { Icon } from "@/components/ui/icon";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { button, field, request } from "../admin/client";
import type { CaptchaChallenge } from "@/lib/modern-auth";

type Turnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string; theme: string; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  remove: (widgetId: string) => void;
};

const widget = () => (window as Window & { turnstile?: Turnstile }).turnstile;

export function CaptchaField({ onReady }: { onReady: (ready: boolean) => void }) {
  const [challenge, setChallenge] = useState<CaptchaChallenge>();
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [scriptReady, setScriptReady] = useState(false);
  const siteKey = challenge?.siteKey;
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    request<CaptchaChallenge>("/api/auth/challenge").then((result) => {
      if (!active) return;
      setChallenge(result);
      onReady(!result.image && result.siteKey === undefined);
    }).catch(() => { if (active) setError("Verifikasi keamanan belum dapat dimuat."); });
    return () => { active = false; };
  }, [attempt, onReady]);

  useEffect(() => {
    const turnstile = scriptReady && widget();
    if (!siteKey || !turnstile || !container.current) return;
    const id = turnstile.render(container.current, {
      sitekey: siteKey, theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      callback: (token) => { setAnswer(token); onReady(true); },
      "expired-callback": () => { setAnswer(""); onReady(false); },
      "error-callback": () => { onReady(false); setError("Verifikasi Turnstile gagal dimuat."); },
    });
    return () => turnstile.remove(id);
  }, [siteKey, scriptReady, onReady, attempt]);

  function refresh() {
    onReady(false);
    setChallenge(undefined);
    setAnswer("");
    setError("");
    setAttempt((value) => value + 1);
  }

  return <div className="space-y-2">
    <input type="hidden" name="ticket" value={challenge?.ticket ?? ""} />
    <input type="hidden" name="answer" value={answer} />
    {challenge?.image && <div className="space-y-2 rounded-lg border border-rule bg-paper p-3">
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
        onError={() => setError("Verifikasi Turnstile gagal dimuat.")} />
      <div ref={container} className="max-w-full overflow-x-auto" />
    </>}
    {!challenge && !error && <p className="text-sm text-muted" role="status">Memuat verifikasi keamanan…</p>}
    {error && <div><p role="alert">{error}</p><button type="button" className={button} onClick={refresh}>Coba lagi</button></div>}
  </div>;
}
