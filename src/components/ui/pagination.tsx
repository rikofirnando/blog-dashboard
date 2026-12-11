import Link from "next/link";
import { paginate, pageWindow } from "@/lib/pagination";

export function Pagination({ total, page, href, itemLabel, size, testId, locale }: {
  total: number; page: number; href: (page: number) => string; itemLabel: string; size?: number; testId?: string; locale?: "id" | "en";
}) {
  const { current, totalPages, start, end } = paginate(total, String(page), size);
  if (totalPages <= 1) return null;
  const control = "inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-rule px-2.5 focus-visible:outline-accent";
  const en = locale === "en";
  const boundary = (label: string, target: number, disabled: boolean, key: string) => disabled
    ? <span aria-disabled="true" className={control + " text-muted opacity-60"}>{label}</span>
    : <Link data-testid={testId && testId + "-" + key + "-link"} className={control + " hover:bg-paper"} href={href(target)}>{label}</Link>;
  return <nav data-testid={testId} aria-label={(en ? "Pages for " : "Halaman ") + itemLabel} className="flex flex-wrap items-center justify-between gap-3 text-sm">
    <p className="text-muted">{en ? "Showing" : "Menampilkan"} {start}–{end} {en ? "of" : "dari"} {total} {itemLabel} • {en ? "Page" : "Halaman"} {current} {en ? "of" : "dari"} {totalPages}</p>
    <div className="flex flex-wrap items-center gap-1">
      {boundary(locale === "id" ? "« Awal" : "« First", 1, current === 1, "first")}
      {boundary(locale === "id" ? "‹ Sebelumnya" : "‹ Prev", current - 1, current === 1, "previous")}
      {pageWindow(current, totalPages).map((item) => typeof item === "number"
        ? <Link key={item} data-testid={testId && testId + "-page-link-" + item} className={control + (current === item ? " border-accent bg-paper font-semibold text-accent" : " hover:bg-paper")}
          aria-current={current === item ? "page" : undefined} href={href(item)}>{item}</Link>
        : <span key={item} aria-hidden="true" className="px-1">…</span>)}
      {boundary(locale === "id" ? "Berikutnya ›" : "Next Page ›", current + 1, current === totalPages, "next")}
      {boundary(locale === "id" ? "Akhir »" : "Last Page »", totalPages, current === totalPages, "last")}
    </div>
  </nav>;
}
