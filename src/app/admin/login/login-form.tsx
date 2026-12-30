"use client";

import Link from "next/link";
import { ArrowLeft, LoaderCircle, LogIn, Mail, MessageCircle, Pencil, Send, Smartphone } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authPhone, email, suppliedPassword, totpCode } from "@/lib/auth-input";
import { recoveryCode } from "@/lib/modern-auth";
import { ThemeToggle } from "../../(public)/theme-toggle";
import { localeEvent, localeKey, useDashboardEnglish } from "../language";
import { loginCopy } from "./login-copy";
import { Button } from "@/components/ui/button";
import { CaptchaField } from "../../(account)/captcha-field";
import { AuthField } from "../../(account)/auth-field";
import { ApiError, formText, request } from "../client";

const methods = {
  emailOtp: { label: "Email", Icon: Mail },
  phoneOtp: { label: "WhatsApp", Icon: MessageCircle },
  telegramOtp: { label: "Telegram", Icon: Send },
  authenticator: { label: "Authenticator", Icon: Smartphone },
} as const;
type Alternative = keyof typeof methods;
type Method = Alternative | "password";
type Copy = typeof loginCopy.id;
type ErrorKey = keyof Copy;
const methodKey = "riko-dashboard-login-method";
const control = "min-h-11 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-ring)]";
const outline = control + " min-w-0 border-ui-border-input bg-ui-surface text-ui-text hover:bg-ui-surface-2";
const primary = control + " w-full bg-ui-primary text-[var(--ui-on-primary)] hover:bg-ui-primary-hover hover:opacity-100";
type Challenge = { stage: "verify" | "enroll"; challenge: string; secret?: string; uri?: string; qr?: string };
type Setup = Pick<Challenge, "secret" | "uri" | "qr">;

export function TotpInstructions({ secret, uri, qr, copy }: Setup & { copy?: Copy }) {
  if (!secret) return null;
  const text = copy ?? loginCopy.id;
  return <div className="space-y-3 rounded-lg border border-rule bg-paper p-4 text-sm">
    <p>{text.scan}</p>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {qr && <img src={qr} width={224} height={224} alt={text.qr} className={copy ? "h-auto max-w-full rounded-lg" : "rounded-lg"} />}
    <p>{text.setupKey} <code className="break-all text-accent">{secret}</code></p>
    <div className="flex flex-wrap gap-3">
      <button type="button" className="text-accent underline" onClick={() => void navigator.clipboard.writeText(secret)}>{text.copyKey}</button>
      {uri && <a href={uri} className="text-accent underline">{text.openApp}</a>}
    </div>
  </div>;
}

export function RecoveryCodes({ codes, copy }: { codes: string[]; copy?: Copy }) {
  const text = codes.join("\n");
  const labels = copy ?? loginCopy.id;
  return <section className="space-y-3 rounded-lg border border-rule bg-paper p-4">
    <h2 className="font-semibold">{labels.recovery}</h2>
    <p className="text-sm text-muted">{labels.saveCodes}</p>
    <ul className={copy ? "grid grid-cols-2 gap-2 break-all font-mono text-xs" : "grid grid-cols-2 gap-1 font-mono text-sm"}>{codes.map((code) => <li key={code}>{code}</li>)}</ul>
    <div className="flex flex-wrap gap-3">
      <button type="button" className="text-accent underline" onClick={() => void navigator.clipboard.writeText(text)}>{labels.copyCodes}</button>
      <a className="text-accent underline" download="kode-pemulihan-blog.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}>{labels.downloadCodes}</a>
    </div>
  </section>;
}

export function LoginForm({ options, registrationOpen }: { options: Record<Method, boolean>; registrationOpen: boolean }) {
  const locale = useDashboardEnglish() ? "en" : "id";
  const copy = loginCopy[locale];
  const [method, setMethod] = useState<Method>("password");
  const [recent, setRecent] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Challenge>();
  const [sent, setSent] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [identity, setIdentity] = useState("");
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [codes, setCodes] = useState<string[]>();
  const [error, setError] = useState<ErrorKey>();
  const [deliveryIssue, setDeliveryIssue] = useState(false);
  const [issues, setIssues] = useState<Record<string, ErrorKey>>({});
  const [busy, setBusy] = useState<"submit" | "resend">();
  const [retryAt, setRetryAt] = useState(0);
  const [limitedUntil, setLimitedUntil] = useState(0);
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(0);
  const pending = useRef(false);
  const focusTarget = useRef<HTMLElement>(null);
  function setFocusTarget(element: HTMLElement | null) {
    focusTarget.current = element;
  }
  const otp = method !== "password" && method !== "authenticator";
  const phone = method === "phoneOtp";
  const alternate = method !== "password";
  const alternatives = (Object.keys(methods) as Alternative[]).filter((value) => options[value]);
  const screen = codes ? "done" : challenge ? challenge.stage : sent ? "sent" : method;
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const wait = Math.max(0, Math.ceil((limitedUntil - now) / 1000));
  const expires = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const canRecover = challenge?.stage === "verify" || !challenge && method === "authenticator";

  useEffect(() => {
    try {
      const value = localStorage.getItem(methodKey);
      if (value) queueMicrotask(() => setRecent(value));
    } catch {}
  }, []);

  useEffect(() => {
    if (screen !== "password" || focusTarget.current?.dataset.returnFocus === "true") focusTarget.current?.focus();
  }, [screen]);

  useEffect(() => {
    const deadline = Math.max(retryAt, limitedUntil, expiresAt);
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [retryAt, limitedUntil, expiresAt]);

  useEffect(() => {
    if (!sent || challenge || !expiresAt) return;
    const channel = method === "emailOtp" ? "email" : method === "phoneOtp" ? "whatsapp" : "telegram";
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/auth/otp?channel=" + channel, { signal: controller.signal, cache: "no-store" });
        if (response.ok && (await response.json()).deliveryIssue && !controller.signal.aborted) setDeliveryIssue(true);
      } catch { /* Verification remains available. */ }
    }, 11_000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [sent, challenge, method, expiresAt]);

  function refreshCaptcha() {
    setReady(false);
    setRevision((value) => value + 1);
  }

  function remember(value: Method) {
    setRecent(value);
    try { localStorage.setItem(methodKey, value); } catch {}
  }

  function select(value: Method, keepIdentity = false) {
    if (pending.current) return;
    setMethod(value);
    setSent(false);
    setRecovery(false);
    setChallenge(undefined);
    setExpiresAt(0);
    setDeliveryIssue(false);
    setError(undefined);
    setIssues({});
    if (!keepIdentity) {
      setIdentity("");
      setRetryAt(0);
    }
    if (value !== "password") remember(value);
    refreshCaptcha();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "resend";
    const askingForCode = otp && !challenge && (!sent || resend);
    const time = Date.now();
    if (limitedUntil > time || askingForCode && retryAt > time) return;
    setError(undefined);

    const captcha = { ticket: formText(form, "ticket"), answer: formText(form, "answer") };
    const password = formText(form, "password");
    const code = formText(form, "code").trim();
    const value = formText(form, "identity");
    const nextIssues: Record<string, ErrorKey> = {};
    if (!challenge && !sent) {
      const identitySchema = phone ? authPhone : method === "authenticator" ? email.or(authPhone) : email;
      if (!identitySchema.safeParse(value).success) nextIssues.identity = phone ? "phoneError" : method === "authenticator" ? "identifierError" : "identityError";
      if (method === "password" && !suppliedPassword.safeParse(password).success) nextIssues.password = "passwordError";
    }
    if ((challenge || sent || method === "authenticator") && !resend && !(recovery ? recoveryCode : totpCode).safeParse(code).success) {
      nextIssues.code = recovery ? "recoveryError" : "codeError";
    }
    const imageInput = element.querySelector<HTMLInputElement>("#login-captcha");
    if (!challenge && !ready) nextIssues["login-captcha"] = imageInput ? "imageError" : "captchaError";
    setIssues(nextIssues);
    const first = Object.keys(nextIssues)[0];
    if (first) {
      requestAnimationFrame(() => (element.querySelector<HTMLElement>("#" + first) ?? focusTarget.current)?.focus());
      return;
    }
    if (!navigator.onLine) {
      setError("offline");
      return;
    }

    pending.current = true;
    setBusy(resend ? "resend" : "submit");
    remember(method);
    let navigating = false;
    try {
      if (challenge) {
        const result = await request<{ recoveryCodes?: string[] }>("/api/auth/2fa/verify", "POST", { challenge: challenge.challenge, code });
        if (result.recoveryCodes) { setCodes(result.recoveryCodes); return; }
      } else {
        const result = await request<Challenge | { stage: "complete" } | { stage: "sent"; retryAfterSeconds: number }>(
          otp ? "/api/auth/otp" : method === "password" ? "/api/auth/login" : "/api/auth/authenticator", "POST",
          otp ? { method, [phone ? "phone" : "email"]: value, captcha, code: askingForCode ? undefined : code } :
            method === "password" ? { email: value, password, captcha } : { identifier: value, code, captcha },
        );
        if (result.stage === "sent" || "challenge" in result) {
          const received = Date.now();
          setNow(received);
          // The server uses a five-minute lifetime but does not expose an expiry timestamp.
          setExpiresAt(received + 300_000);
          if (result.stage === "sent") {
            setSent(true);
            setDeliveryIssue(false);
            setRetryAt(received + result.retryAfterSeconds * 1000);
            if (resend) requestAnimationFrame(() => element.querySelector<HTMLInputElement>("#code")?.focus());
          } else {
            setRecovery(false);
            setChallenge(result);
          }
          return;
        }
      }
      window.location.replace("/admin/profile");
      navigating = true;
    } catch (failure) {
      if (failure instanceof ApiError) {
        const received = Date.now();
        setNow(received);
        if (failure.retryAfterSeconds) {
          const deadline = received + failure.retryAfterSeconds * 1000;
          if (failure.status === 429) setLimitedUntil(deadline);
          if (askingForCode) setRetryAt(deadline);
        }
        if (failure.status === 429) setError("limit");
        else if (failure.code === "CAPTCHA_FAILED") setError("captchaFailed");
        else if (failure.code === "OTP_UNAVAILABLE") setError("delivery");
        else if (challenge && received >= expiresAt) setError("expired");
        else if (failure.status === 401) setError("invalid");
        else setError("failed");
      } else {
        setError(navigator.onLine ? "failed" : "offline");
      }
    } finally {
      if (!navigating) {
        if (!challenge) refreshCaptcha();
        setBusy(undefined);
        pending.current = false;
      }
    }
  }

  const SubmitIcon = otp && !sent && !challenge ? Send : LogIn;

  const errorText = error ? copy[error] : wait ? copy.limit : "";
  const timerText = `${Math.floor(expires / 60)}:${String(expires % 60).padStart(2, "0")}`;
  const countdownText = (label: string, seconds: number) => seconds ? `${label} (${seconds}s)` : label;
  const title = challenge ? (challenge.stage === "enroll" ? copy.enroll : copy.factor)
    : sent ? copy.enterCode : alternate ? methods[method].label : copy.heading;
  const issue = (field: string) => issues[field] ? copy[issues[field]] : undefined;

  return <section data-dashboard-login lang={locale} className="space-y-4 font-ui text-ui-text">
    <nav aria-label={copy.heading} className="flex flex-wrap items-center justify-between gap-x-2">
      <Link href="/" className={control + " inline-flex items-center gap-2 text-sm font-semibold text-[var(--ui-link)]"}>
        <ArrowLeft size={16} aria-hidden />{copy.back}
      </Link>
      <div className="flex items-center gap-2">
        <Button data-testid="dashboard-login-language-button" variant="outline" className={outline + " px-2"}
          aria-label={locale === "id" ? "Bahasa: Indonesia. Switch to English" : "Language: English. Ganti ke Bahasa Indonesia"}
          onClick={() => {
            try { localStorage.setItem(localeKey, locale === "id" ? "en" : "id"); } catch {}
            window.dispatchEvent(new Event(localeEvent));
          }}><span className={locale === "id" ? "font-bold text-[var(--ui-link)]" : "text-ui-muted"}>ID</span>
          <span aria-hidden>/</span><span className={locale === "en" ? "font-bold text-[var(--ui-link)]" : "text-ui-muted"}>EN</span></Button>
        <ThemeToggle locale={locale} testId="dashboard-login-theme-button"
          className={outline + " inline-grid size-11 place-items-center border"} />
      </div>
    </nav>
    <header className="space-y-1">
      <p className="text-sm font-semibold text-[var(--ui-link)]">Learn with Riko</p>
      <h1 ref={screen === "password" ? setFocusTarget : undefined} data-return-focus={revision > 0} tabIndex={-1}
        className="text-2xl font-bold sm:text-[28px] sm:leading-9">{copy.heading}</h1>
    </header>
    <div className="space-y-4 rounded-panel border border-ui-border bg-ui-surface p-6">
      {codes ? <>
        <div ref={setFocusTarget} tabIndex={-1}><RecoveryCodes codes={codes} copy={copy} /></div>
        <Button className={primary} onClick={() => window.location.replace("/admin/profile")}>{copy.continue}</Button>
      </> : <>
        {(alternate || challenge) && <div className="space-y-2">
          {!challenge && <Button data-testid="dashboard-login-other-methods-button" variant="ghost" className={control + " -ml-2 px-2 text-[var(--ui-link)]"} disabled={!!busy}
            onClick={() => select("password")}><ArrowLeft size={16} aria-hidden />{copy.other}</Button>}
          <h2 ref={setFocusTarget} tabIndex={-1} className="text-lg font-bold">{title}</h2>
        </div>}
        <form method="post" noValidate onSubmit={submit} className="grid gap-y-4" aria-busy={!!busy}>
          {!challenge && <AuthField label={phone ? copy.phone : method === "authenticator" ? copy.identifier : copy.email}
            icon={phone ? "phone" : "mail"} name="identity" login={copy} value={identity}
            onChange={(event) => setIdentity(event.target.value)} feedback={issue("identity")}
            type={phone ? "tel" : method === "authenticator" ? "text" : "email"} inputMode={phone ? "tel" : undefined}
            placeholder={phone ? "+6281234567890" : undefined} readOnly={sent} autoComplete="username" required />}
          {!challenge && !alternate && <>
            <AuthField label={copy.password} icon="lock" name="password" login={copy} feedback={issue("password")}
              testId="dashboard-login-password-input" type="password" autoComplete="current-password" required />
            {!options.password && <p className="text-sm text-ui-muted">{copy.owner}</p>}
          </>}
          {method === "telegramOtp" && !sent && !challenge && <ol className="list-decimal space-y-1 pl-5 text-sm text-ui-muted">
            <li>{copy.telegramStart}</li><li>{copy.telegramSend}</li>
          </ol>}
          {sent && !challenge && <div className="space-y-1 text-sm text-ui-muted">
            <p role="status">{copy.sent}</p>
            <p className="tabular-nums">{expires ? `${copy.expires} ${timerText}` : copy.expiredCode}</p>
            <Button data-testid="dashboard-login-edit-identity-button" variant="ghost" className={control + " -ml-2 px-2 text-[var(--ui-link)]"} disabled={!!busy}
              onClick={() => select(method, true)}><Pencil size={16} aria-hidden />{phone ? copy.editPhone : copy.editEmail}</Button>
          </div>}
          {challenge && <>
            <TotpInstructions {...challenge} copy={copy} />
            <p className="text-sm tabular-nums text-ui-muted">{expires ? `${copy.expires} ${timerText}` : copy.expired}</p>
          </>}
          {(challenge || sent || method === "authenticator") && <AuthField
            key={recovery ? "recovery" : sent && !challenge ? expiresAt : "code"} label={recovery ? copy.recovery : copy.code} login={copy}
            icon="lock" name="code" testId={recovery ? "dashboard-login-recovery-input" : "dashboard-login-code-input"}
            autoComplete={recovery ? "off" : "one-time-code"} inputMode={recovery ? "text" : "numeric"}
            autoCapitalize="none" spellCheck={false} maxLength={recovery ? 32 : 6} feedback={issue("code")} required />}
          {canRecover && <Button data-testid="dashboard-login-recovery-toggle" variant="ghost" className={control + " justify-self-start px-0 text-[var(--ui-link)] underline"}
            disabled={!!busy} onClick={(event) => {
              const form = event.currentTarget.form;
              setRecovery(!recovery);
              setIssues({});
              setError(undefined);
              requestAnimationFrame(() => form?.querySelector<HTMLInputElement>("#code")?.focus());
            }}>{recovery ? copy.useAuthenticator : copy.useRecovery}</Button>}
          {!challenge && <CaptchaField key={revision} onReady={setReady} locale={locale} feedback={issue("login-captcha")} />}
          <div aria-live="assertive" aria-atomic="true" className={error || wait ? "text-sm text-[var(--ui-danger)]" : "sr-only"}>
            {errorText}{wait > 0 && <span aria-hidden> ({wait}s)</span>}
            {!errorText && issue(Object.keys(issues)[0])}
          </div>
          {deliveryIssue && sent && !challenge && <p role="status" className="text-sm text-ui-muted">{copy.delivery}</p>}
          <Button data-testid="dashboard-login-submit-button" type="submit" className={primary} disabled={!!busy}
            aria-disabled={!!busy || wait > 0 || otp && !sent && remaining > 0}>
            {busy === "submit" ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> : <SubmitIcon size={16} aria-hidden />}
            {busy === "submit" ? copy.processing : challenge || sent ? copy.verify
              : otp ? countdownText(copy.send, Math.max(remaining, wait)) : copy.signIn}
          </Button>
          {sent && !challenge && <Button data-testid="dashboard-login-resend-button" type="submit" value="resend" variant="outline" className={outline}
            disabled={!!busy} aria-disabled={!!busy || remaining > 0 || wait > 0}>
            {busy === "resend" ? <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> : <Send size={16} aria-hidden />}
            {busy === "resend" ? copy.processing : countdownText(copy.resend, Math.max(remaining, wait))}
          </Button>}
          {challenge && <Button variant="outline" className={outline} disabled={!!busy}
            onClick={() => select(method, true)}><ArrowLeft size={16} aria-hidden />{copy.restart}</Button>}
        </form>
        {!alternate && !challenge && alternatives.length > 0 && <>
          <div className="flex items-center gap-2 text-center text-sm text-ui-muted">
            <span aria-hidden className="h-px flex-1 bg-ui-border" />{copy.or}<span aria-hidden className="h-px flex-1 bg-ui-border" />
          </div>
          <div className={alternatives.length === 1 ? "grid" : "grid grid-cols-2 gap-2"}>
            {[...alternatives.filter((value) => value === recent), ...alternatives.filter((value) => value !== recent)].map((value) => {
              const { label, Icon } = methods[value];
              return <Button key={value} data-testid={`dashboard-login-${label.toLowerCase()}-button`} variant="outline"
                className={outline + " gap-1.5 px-1 text-xs sm:text-sm"} disabled={!!busy} onClick={() => select(value)}>
                <Icon size={16} aria-hidden className="shrink-0" />{label}
              </Button>;
            })}
          </div>
        </>}
      </>}
    </div>
    {registrationOpen && <p className="text-center text-sm text-ui-muted">{copy.registerPrompt}{" "}
      <Link className={control + " inline-flex items-center font-semibold text-[var(--ui-link)] underline"} href="/register">{copy.register}</Link>
    </p>}
  </section>;
}
