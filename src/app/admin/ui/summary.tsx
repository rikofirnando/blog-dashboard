import Link from "next/link";
import type { ReactNode } from "react";
import { dashboardNumber } from "@/lib/dashboard-format";

export function ActionLink({ href, children, testId }: { href: string; children: ReactNode; testId: string }) {
  return <Link href={href} data-testid={testId} className="inline-flex min-h-11 items-center gap-2 font-semibold text-ui-link underline underline-offset-4 hover:text-ui-primary-hover md:min-h-9">{children}</Link>;
}

export function Tabs({ label, items }: { label: string; items: { label: string; href: string; count?: number; active: boolean }[] }) {
  return <nav aria-label={label} className="flex gap-4 overflow-x-auto border-b border-rule p-1">
    {items.map(item => <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent font-semibold hover:text-accent aria-[current=page]:border-accent aria-[current=page]:text-accent motion-safe:transition-colors">
      {item.label}{item.count != null && <span className="text-xs tabular-nums">{dashboardNumber.format(item.count)}</span>}
    </Link>)}
  </nav>;
}

export function MetricCard({ label, value, context, href }: { label: string; value: ReactNode; context: ReactNode; href?: string }) {
  const content = <><span className="text-sm font-semibold">{label}</span>
    <strong className="break-words text-[1.75rem] leading-[2.125rem]">{value}</strong>
    <span className="text-xs font-medium text-muted">{context}</span></>;
  const style = "grid gap-2 rounded-panel border border-rule bg-card p-4 md:p-5";
  return href ? <Link href={href} className={style + " hover:border-accent"}>{content}</Link> : <div className={style}>{content}</div>;
}

export function ViewTabs<T extends string>({ label, items, value, onChange }: {
  label: string; items: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void;
}) {
  return <div role="group" aria-label={label} className="flex gap-3 overflow-x-auto border-b border-rule p-1">
    {items.map(item => <button key={item.id} type="button" aria-pressed={item.id === value} onClick={() => onChange(item.id)}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-2 font-semibold hover:text-accent aria-pressed:border-accent aria-pressed:text-accent">
      {item.label}{item.count != null && <span className="text-xs tabular-nums">{dashboardNumber.format(item.count)}</span>}
    </button>)}
  </div>;
}
