"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DataPopup, LayoutSwitch, SortMenu, type DataLayout } from "../data-controls";
import { dashboardNumber } from "@/lib/dashboard-format";
import { FilterChips, SearchBox } from "../ui/list";
import { useDashboardEnglish } from "../language";

const sortOptions = [
  ["recent", "Terakhir diubah"], ["oldest", "Terlama diubah"], ["title", "Judul A–Z"], ["title-desc", "Judul Z–A"],
] as const;

type StatusTab = { label: string; englishLabel: string; href: string; active: boolean; count: number };

function AnimatedTabs({ items, en }: { items: StatusTab[]; en: boolean }) {
  return <nav aria-label={en ? "Article status" : "Status artikel"} className="overflow-x-auto border-b border-rule">
    <div className="relative grid min-w-max"
      style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map(({ label, englishLabel, href, active, count }) => <Link key={label} href={href} prefetch={false}
        scroll={false} aria-current={active ? "page" : undefined}
        className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap px-2 font-semibold hover:text-accent focus-visible:outline-offset-[-2px] aria-[current=page]:text-accent">
        {en ? englishLabel : label} <span className={`text-xs tabular-nums ${active ? "text-accent" : "text-muted"}`}>{dashboardNumber.format(count)}</span>
      </Link>)}
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-accent motion-safe:transition-transform motion-safe:duration-200"
        style={{ width: `${100 / items.length}%`, transform: `translateX(${items.findIndex(tab => tab.active) * 100}%)` }} />
    </div>
  </nav>;
}

export function PostFilters({ children, filterFormKey, q, sort, view, canCreate, statusTabs, activeFilters }:
  { children: ReactNode; filterFormKey: string; q?: string; sort: string; view: DataLayout; canCreate: boolean;
    statusTabs: StatusTab[];
    activeFilters: { id: string; label: string }[];
  }) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const [updating, startTransition] = useTransition();
  const pending = useRef<(() => void) | null>(null);
  const search = useRef<HTMLInputElement>(null);

  function update(changes: Record<string, string>) {
    pending.current?.();
    const query = new URLSearchParams(window.location.search);
    const previous = query.toString();
    query.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value.trim()) query.set(key, value.trim());
      else query.delete(key);
    }
    startTransition(() => {
      if (query.toString() === previous) router.refresh();
      else router.replace("/admin/posts?" + query, { scroll: false });
    });
  }

  function apply(event: FormEvent<HTMLFormElement>, close: () => void) {
    event.preventDefault();
    const filters = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]));
    update({ ...filters, q: search.current?.value ?? "" });
    close();
  }

  return <div className="min-w-0 space-y-3">
    <AnimatedTabs items={statusTabs} en={en} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <form key={filterFormKey} method="get" action="/admin/posts" className="relative min-w-0 flex-1 basis-48" onSubmit={(event) => {
        event.preventDefault();
        update({ q: search.current?.value ?? "" });
      }}>
        <SearchBox label={en ? "Search articles" : "Cari artikel"} placeholder={en ? "Title or permalink" : "Judul atau permalink"}
          initial={q} inputRef={search} pending={pending} testId="posts-search" onSearch={value => update({ q: value })} />
      </form>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <LayoutSwitch value={view} onChange={(layout) => {
          const value = search.current?.value ?? "";
          update({ view: layout, q: value });
        }} />
        <DataPopup label="Filter" icon="filter" sheet>{(close) => <form key={filterFormKey} className="space-y-3" onSubmit={(event) => apply(event, close)}>
          {children}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => {
              update({ status: "", categoryId: "", tagId: "", seriesId: "", authorId: "", language: "", permalink: "", q: search.current?.value ?? "" });
              close();
            }}>Reset</Button>
            <Button type="submit">Terapkan filter</Button>
          </div>
        </form>}</DataPopup>
        <SortMenu value={sort} options={sortOptions} onChange={(value) => update({ sort: value, q: search.current?.value ?? "" })} />
        {canCreate && <Button asChild><Link href="/admin/posts/new"><Icon name="plus" />{en ? "Write article" : "Tulis artikel"}</Link></Button>}
      </div>
    </div>
    {updating && <p role="status" className="text-muted">{en ? "Loading articles…" : "Memuat artikel…"}</p>}
    <FilterChips filters={activeFilters} remove={id => update({ [id]: "", q: search.current?.value ?? "" })}
      reset={() => update({ status: "", categoryId: "", tagId: "", seriesId: "", authorId: "", language: "", permalink: "", q: search.current?.value ?? "" })} />
  </div>;
}
