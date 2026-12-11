"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { control } from "./common";
import { ErrorText, RequestFailure } from "./client";

export function Field({ label, help, error, testId, field, children }: {
  label: string; help?: string; error?: unknown; testId: string; field: string; children: ReactNode;
}) {
  return <div className="min-w-0 space-y-1.5">
    <label className="block text-sm font-semibold" htmlFor={testId}>{label}</label>
    {children}
    {help && <p className="text-xs text-muted" id={testId + "-help"}>{help}</p>}
    <ErrorText error={error} field={field} testId={testId + "-validation-message"} />
  </div>;
}

export function TextField({ name, label, help, error, testId, field, ...props }: ComponentPropsWithoutRef<"input"> & {
  name: string; label: string; help?: string; error?: unknown; testId: string; field?: string;
}) {
  const key = field ?? name;
  const invalid = error instanceof RequestFailure && Boolean(error.error.details?.[key]);
  const describedBy = [help && testId + "-help", invalid && testId + "-validation-message"].filter(Boolean).join(" ");
  return <Field label={label} help={help} error={error} testId={testId} field={key}>
    <input className={control} id={testId} data-testid={testId} name={name}
      aria-describedby={describedBy || undefined} aria-invalid={invalid || undefined} {...props} />
  </Field>;
}
