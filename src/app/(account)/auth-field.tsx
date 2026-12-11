"use client";

import { useState, type ComponentProps } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { field } from "../admin/client";

export const authCard = "space-y-4 rounded-card border border-rule bg-card p-4 shadow-sm before:mb-4 before:block before:h-1 before:rounded-full before:bg-gradient-to-r before:from-accent before:to-transparent sm:p-5";

export function AuthField({ label, icon, type, testId, ...props }: ComponentProps<"input"> & { label: string; icon: IconName; testId?: string }) {
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  return <div className="min-w-0">
    <label className="block text-sm font-semibold" htmlFor={props.name}>{label}</label>
    <div className="relative mt-1">
      <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted"><Icon name={icon} small /></span>
      <input {...props} data-testid={testId} id={props.name} type={password && visible ? "text" : type}
        className={field + " pl-9 " + (password ? "pr-12" : "")} />
      {password && <button type="button" title={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-label={visible ? "Sembunyikan " + label.toLowerCase() : "Tampilkan " + label.toLowerCase()}
        data-testid={testId?.replace(/-input$/, "-visibility-button")} aria-pressed={visible} className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-md text-muted hover:text-accent focus-visible:outline-focus"
        onClick={() => setVisible((value) => !value)}><Icon name={visible ? "eyeOff" : "preview"} /></button>}
    </div>
  </div>;
}
