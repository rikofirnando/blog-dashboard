"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Locale } from "@/app/(public)/shell";
import { Button } from "@/components/ui/button";
import type { CartItem, PracticeEnvelope, PracticeProfile } from "@/lib/practice/schemas";
import { practiceHref, translate } from "./common";

export type Cart = { items: CartItem[]; count: number };
type Failure = Extract<PracticeEnvelope<never>, { success: false }>["error"];
type Success<T> = Extract<PracticeEnvelope<T>, { success: true }>;

export class RequestFailure extends Error {
  constructor(readonly error: Failure, readonly status: number) { super(error.message); }
}

async function call<T>(path: string, method = "GET", input?: unknown, signal?: AbortSignal): Promise<Success<T>> {
  const response = await fetch("/api/practice" + path, {
    method, signal, cache: "no-store",
    ...(input === undefined ? {} : { body: JSON.stringify(input), headers: { "Content-Type": "application/json" } }),
  });
  const result = await response.json() as PracticeEnvelope<T>;
  if (!result.success) throw new RequestFailure(result.error, response.status);
  return result;
}

export function useLabQuery<T>(path: string | null) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ path: string; response?: Success<T>; error?: unknown }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void call<T>(path, "GET", undefined, controller.signal)
      .then((response) => { if (!controller.signal.aborted) setState({ path, response }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setState({ path, error }); });
    return () => controller.abort();
  }, [path, version]);
  return {
    response: state?.path === path ? state.response : undefined,
    error: state?.path === path ? state.error : undefined,
    reload: () => setVersion((previous) => previous + 1),
  };
}

type LabContext = {
  locale: Locale;
  profile: PracticeProfile | undefined;
  ready: boolean;
  count: number;
  refresh: () => void;
  toast: (message: string) => void;
};
const Lab = createContext<LabContext | null>(null);

export function PracticeClient({ locale, children }: { locale: Locale; children: ReactNode }) {
  const me = useLabQuery<PracticeProfile>("/auth/me");
  const profile = me.response?.data;
  const cart = useLabQuery<Cart>(profile ? "/cart" : null);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = useCallback((message: string) => {
    clearTimeout(timer.current);
    setNotice(message);
    timer.current = setTimeout(() => setNotice(""), 4500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <Lab.Provider value={{
    locale, profile, ready: !!(me.response || me.error), count: profile ? cart.response?.data.count ?? 0 : 0,
    refresh: () => { me.reload(); cart.reload(); }, toast,
  }}>
    {children}
    <p role="status" aria-live="polite" data-testid="practice-feedback-toast"
      className="fixed bottom-5 left-1/2 z-[70] w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-md border border-accent bg-card px-4 py-3 text-sm text-ink shadow-lg empty:sr-only">{notice}</p>
  </Lab.Provider>;
}

export function useLab() {
  const lab = useContext(Lab);
  if (!lab) throw new Error("PracticeClient is required.");
  return { ...lab, t: (id: string, en: string) => translate(lab.locale, id, en),
    href: (path = "", query?: Record<string, string>) => practiceHref(lab.locale, path, query) };
}

export function useLabAction() {
  const { refresh } = useLab();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const inFlight = useRef(false);
  async function run<T>(operation: () => Promise<T>, refreshAfter = true) {
    if (inFlight.current) return undefined;
    setPending(true);
    inFlight.current = true;
    setError(undefined);
    try {
      const result = await operation();
      if (refreshAfter) refresh();
      return result;
    } catch (error) {
      setError(error);
      if (error instanceof RequestFailure && error.status === 401) refresh();
      return undefined;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return { pending, error, run, clear: () => setError(undefined) };
}

export async function mutate<T>(path: string, method: "POST" | "PATCH" | "DELETE", input?: unknown) {
  return (await call<T>(path, method, input)).data;
}

export function ErrorText({ error, testId, field }: { error: unknown; testId: string; field?: string }) {
  const { t } = useLab();
  if (!error) return null;
  const failure = error instanceof RequestFailure ? error.error : null;
  const details = field && failure?.details?.[field];
  if (field && !details) return null;
  return <p role="alert" data-testid={testId} id={testId} className="text-sm font-medium text-[var(--color-danger)]">
    {details ? details.join(" ") : failure ? <><code translate="no">{failure.code}</code> · {failure.message}</> :
      t("Permintaan lab gagal. Coba lagi.", "The practice request failed. Try again.")}
  </p>;
}

export function Waiting({ testId }: { testId: string }) {
  const { t } = useLab();
  return <p role="status" data-testid={testId} className="text-sm text-muted">{t("Memuat…", "Loading…")}</p>;
}

export function SignInPrompt({ testId }: { testId: string }) {
  const { ready, t, href } = useLab();
  return ready ? <div className="space-y-3" data-testid={testId + "-message"}>
    <p>{t("Masuk dengan akun latihan untuk melanjutkan.", "Sign in with a practice account to continue.")}</p>
    <Button asChild><Link href={href("/login")} data-testid={testId + "-login-link"}>{t("Masuk ke lab", "Sign in to practice")}</Link></Button>
  </div> : <Waiting testId={testId + "-loading"} />;
}
