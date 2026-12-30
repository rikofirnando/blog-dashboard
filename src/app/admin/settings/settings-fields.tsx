import type { ComponentProps, ReactNode } from "react";
import { field } from "../client";

export const settingsInput = field + " h-10 py-0 text-sm";
export const settingsLabel = "mb-1.5 block text-sm font-medium";
export const settingsGrid = "grid min-w-0 gap-x-4 gap-y-4 md:grid-cols-2";

export function IconInput({ icon, ...props }: Omit<ComponentProps<"input">, "className"> & { icon: ReactNode }) {
  return <span className="relative block w-full">
    <input {...props} className="block h-10 w-full rounded-lg border border-[var(--ui-border-input)] bg-[var(--ui-surface)] pl-10 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" />
    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 grid size-4 -translate-y-1/2 place-items-center text-muted [&>svg]:size-4">{icon}</span>
  </span>;
}
