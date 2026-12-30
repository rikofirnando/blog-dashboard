"use client";

import { useState, type ComponentProps } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { field } from "../admin/client";

export const authCard = "space-y-4 rounded-card border border-rule bg-card p-4 shadow-sm before:mb-4 before:block before:h-1 before:rounded-full before:bg-gradient-to-r before:from-accent before:to-transparent sm:p-5";

export function AuthField({ label, icon, type, testId, feedback, login, ...props }: ComponentProps<"input"> & { label: string; icon: IconName; testId?: string; feedback?: string; login?: { show: string; hide: string; caps: string } }) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const password = type === "password";
  return <div className="min-w-0">
    <label className={login ? "mb-1.5 block text-sm font-semibold" : "block text-sm font-semibold"} htmlFor={props.name}>{label}</label>
    <div className={login ? "relative" : "relative mt-1"}>
      <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted"><Icon name={icon} small /></span>
      <input {...props} data-testid={testId} id={props.name} type={password && visible ? "text" : type}
        aria-invalid={feedback ? true : props["aria-invalid"]}
        aria-describedby={[props["aria-describedby"], feedback && props.name + "-error", login && password && caps && "password-caps"].filter(Boolean).join(" ") || undefined}
        onKeyDown={login && password ? (event) => setCaps(event.getModifierState("CapsLock")) : props.onKeyDown}
        onKeyUp={login && password ? (event) => setCaps(event.getModifierState("CapsLock")) : props.onKeyUp}
        onBlur={login && password ? () => setCaps(false) : props.onBlur}
        className={(login ? "h-11 w-full rounded-lg border border-ui-border-input bg-ui-surface px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-ring)] aria-[invalid=true]:border-[var(--ui-danger)]" : field) + " pl-9 " + (password ? "pr-12" : "")} />
      {password && <button type="button" title={visible ? login?.hide ?? "Sembunyikan kata sandi" : login?.show ?? "Tampilkan kata sandi"}
        aria-label={login ? (visible ? login.hide : login.show) : visible ? "Sembunyikan " + label.toLowerCase() : "Tampilkan " + label.toLowerCase()}
        data-testid={testId?.replace(/-input$/, "-visibility-button")} aria-pressed={visible} className={login ? "absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-ui-muted hover:text-ui-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ui-ring)]" : "absolute inset-y-0 right-1 grid w-10 place-items-center rounded-md text-muted hover:text-accent focus-visible:outline-focus"}
        onClick={() => setVisible((value) => !value)}><Icon name={visible ? "eyeOff" : "preview"} /></button>}
    </div>
    {feedback && <p id={props.name + "-error"} className="mt-1 text-sm text-[var(--ui-danger)]">{feedback}</p>}
    {login && password && <div role="status">{caps && <p id="password-caps" className="mt-1 text-sm text-[var(--ui-warning)]">{login.caps}</p>}</div>}
  </div>;
}
