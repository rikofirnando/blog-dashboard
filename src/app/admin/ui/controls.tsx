"use client";

import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "./confirm-dialog";
import { useDashboardEnglish } from "../language";

const variants = { primary: "default", secondary: "outline", ghost: "ghost", danger: "destructive" } as const;

export function Action({ variant = "primary", loading, compact, disabled, reason, children, className = "", ...props }:
  Omit<ComponentProps<typeof Button>, "asChild" | "variant"> & {
    variant?: keyof typeof variants; loading?: boolean; compact?: boolean; reason?: string;
  }) {
  return <Button {...props} variant={variants[variant]} className={`ui-action ${className}`}
    data-density={compact ? "compact" : undefined} data-tone={variant}
    title={(disabled && reason) || props.title || props["aria-label"]} disabled={disabled || loading} aria-busy={loading}>
    <span className={loading ? "opacity-0 inline-flex items-center gap-2" : "inline-flex items-center gap-2"}>{children}</span>
    {loading && <LoaderCircle aria-hidden className="absolute size-4 motion-safe:animate-spin" />}
  </Button>;
}

export function Field({ label, help, error, optional, stored, validate, ...input }: Omit<ComponentProps<"input">, "id" | "defaultValue"> & {
  id: string; label: string; help?: string; error?: string; optional?: boolean; stored?: boolean;
  value: string; validate?: (value: string) => string | undefined;
}) {
  const en = useDashboardEnglish();
  const [visible, reveal] = useState(false);
  const [touched, touch] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const secret = input.type === "password";
  const issue = validate?.(input.value);
  const message = error || (touched && issue);
  useEffect(() => { ref.current?.setCustomValidity(issue ?? ""); }, [issue]);
  return <div className="grid min-w-0 gap-1">
    <label htmlFor={input.id} className="font-semibold">{label} {optional && (en ? "(optional)" : "(opsional)")}</label>
    <div className="flex items-center gap-1">
      <input {...input} autoComplete={secret ? "new-password" : input.autoComplete} ref={ref} type={secret && visible ? "text" : input.type} className={`ui-field ${input.className ?? ""}`}
        aria-invalid={!!message} aria-describedby={input.id + "-help"}
        onChange={event => { if (!event.target.value) reveal(false); input.onChange?.(event); }}
        onInvalid={event => { touch(true); input.onInvalid?.(event); }}
        onBlur={event => { touch(true); input.onBlur?.(event); }} />
      {secret && input.value && <Action variant="ghost" aria-label={visible ? (en ? "Hide" : "Sembunyikan") : (en ? "Show" : "Tampilkan")}
        data-testid={input.id + "-reveal-button"} onClick={() => reveal(!visible)}>{visible ? <EyeOff /> : <Eye />}</Action>}
    </div>
    <div id={input.id + "-help"} className="flex justify-between gap-2 text-xs text-muted">
      <span>{stored && !input.value ? (en ? "Already saved" : "Sudah tersimpan") : help}</span>
      {input.maxLength != null && <span>{input.value.length}/{input.maxLength}</span>}
      {message && <span role="alert" className="text-ui-danger">{message}</span>}
    </div>
  </div>;
}

export function Check({ label, immediate, ...input }: ComponentProps<"input"> & { label: string; immediate?: boolean }) {
  return <label className="inline-flex min-h-11 items-center gap-2">
    <input {...input} type="checkbox" role={immediate ? "switch" : undefined} className={immediate ? "ui-switch" : "size-4 accent-accent"} />
    {label}
  </label>;
}

export function SaveBar({ dirty, saving, children, saveContent, saveButtonRef }: {
  dirty: boolean; saving?: boolean; children?: ReactNode; saveContent?: ReactNode; saveButtonRef?: Ref<HTMLButtonElement>;
}) {
  const en = useDashboardEnglish();
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const warning = en ? "Unsaved changes" : "Ada perubahan belum disimpan";
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    function leave(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest("a[href]");
      if (event.defaultPrevented || !(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") ||
          link.hasAttribute("download") || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          link.origin !== location.origin || (link.pathname === location.pathname && link.search === location.search)) return;
      event.preventDefault();
      event.stopPropagation();
      const href = link.href;
      void ask({
        testId: "dashboard-leave-page-dialog",
        title: en ? "Leave this page?" : "Tinggalkan halaman ini?",
        description: en ? "Leaving this page will discard your unsaved changes."
          : "Jika meninggalkan halaman ini, perubahan yang belum disimpan akan hilang.",
        variant: "discard",
        cancelLabel: en ? "Keep editing" : "Lanjut mengedit",
        confirmLabel: en ? "Leave page" : "Tinggalkan halaman",
      }, link).then(confirmed => { if (confirmed) router.push(href); });
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", leave, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", leave, true); };
  }, [dirty, ask, en, router]);
  return <>{dialog}{dirty && <div className="ui-bulk"><span role="status">{warning}</span>{children}
    <Action type="submit" loading={saving} ref={saveButtonRef} className={saveContent ? "h-10" : undefined}>{saveContent ?? (en ? "Save changes" : "Simpan perubahan")}</Action></div>}</>;
}
