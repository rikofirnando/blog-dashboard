"use client";

import type { ReactNode } from "react";
import { useDashboardEnglish } from "../language";

export function LoadingRegion({ children, testId }: { children: ReactNode; testId?: string }) {
  const en = useDashboardEnglish();
  return <div role="status" aria-busy="true" data-testid={testId}>
    <span className="sr-only">{en ? "Loading data…" : "Memuat data…"}</span>
    <div aria-hidden="true">{children}</div>
  </div>;
}
