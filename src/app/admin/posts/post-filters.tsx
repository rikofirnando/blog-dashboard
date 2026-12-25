"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DataPopup, LayoutSwitch, SortMenu, type DataLayout } from "../data-controls";
import { Tabs } from "../ui/summary";
import { FilterChips, SearchBox } from "../ui/list";
import { useDashboardEnglish } from "../language";

const sortOptions = [
  ["recent", "Terakhir diubah"], ["oldest", "Terlama diubah"], ["title", "Judul A–Z"], ["title-desc", "Judul Z–A"],
] as const;

export function PostFilters({ children, q, sort, view, trash, canCreate, statusTabs, activeFilters }:
  { children: ReactNode; q?: string; sort: string; view: DataLayout; trash: boolean; canCreate: boolean;
    statusTabs: { label: string; englishLabel: string; href: string; active: boolean; count?: number }[];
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
    <Tabs label={en ? "Article status" : "Status artikel"}
      items={statusTabs.map(tab => ({ ...tab, label: en ? tab.englishLabel : tab.label }))} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <form method="get" action="/admin/posts" className="relative min-w-0 flex-1 basis-48" onSubmit={(event) => {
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
        <DataPopup label="Filter" icon="filter" sheet>{(close) => <form className="space-y-3" onSubmit={(event) => apply(event, close)}>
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
        {trash && <Button variant="outline" onClick={() => update({ trash: "", q: search.current?.value ?? "" })}>
          <Icon name="articles" />{en ? "Article list" : "Daftar artikel"}
        </Button>}
        {canCreate && <Button asChild><Link href="/admin/posts/new"><Icon name="plus" />{en ? "Write article" : "Tulis artikel"}</Link></Button>}
      </div>
    </div>
    {updating && <p role="status" className="text-muted">{en ? "Loading articles…" : "Memuat artikel…"}</p>}
    <FilterChips filters={activeFilters} remove={id => update({ [id]: "", q: search.current?.value ?? "" })}
      reset={() => update({ status: "", categoryId: "", tagId: "", seriesId: "", authorId: "", language: "", permalink: "", q: search.current?.value ?? "" })} />
  </div>;
}
