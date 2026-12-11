import Link from "next/link";
import { paginate, pageWindow } from "@/lib/pagination";

export function Pagination({ total, page, href, itemLabel, size }: {
  total: number; page: number; href: (page: number) => string; itemLabel: string; size?: number;
}) {
  const { current, totalPages, start, end } = paginate(total, String(page), size);
  if (totalPages <= 1) return null;
  const control = "inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-rule px-2.5 focus-visible:outline-accent";
  const boundary = (label: string, target: number, disabled: boolean) => disabled
    ? <span aria-disabled="true" className={control + " text-muted opacity-60"}>{label}</span>
    : <Link className={control + " hover:bg-paper"} href={href(target)}>{label}</Link>;
  return <nav aria-label={"Halaman " + itemLabel} className="flex flex-wrap items-center justify-between gap-3 text-sm">
    <p className="text-muted">Menampilkan {start}–{end} dari {total} {itemLabel} • Halaman {current} dari {totalPages}</p>
    <div className="flex flex-wrap items-center gap-1">
      {boundary("« First", 1, current === 1)}
      {boundary("‹ Prev", current - 1, current === 1)}
      {pageWindow(current, totalPages).map((item) => typeof item === "number"
        ? <Link key={item} className={control + (current === item ? " border-accent bg-paper font-semibold text-accent" : " hover:bg-paper")}
          aria-current={current === item ? "page" : undefined} href={href(item)}>{item}</Link>
        : <span key={item} aria-hidden="true" className="px-1">…</span>)}
      {boundary("Next Page ›", current + 1, current === totalPages)}
      {boundary("Last Page »", totalPages, current === totalPages)}
    </div>
  </nav>;
}
