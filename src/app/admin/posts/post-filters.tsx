"use client";

import { Archive, CalendarClock, FilePenLine, Globe, Layers, Trash2, type LucideIcon } from "lucide-react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { collectionToolbarButton, collectionToolbarOutline, DataPopup, LayoutSwitch, SortMenu, type DataLayout } from "../data-controls";
import { FilterChips, SearchBox } from "../ui/list";
import { useDashboardEnglish } from "../language";
import { SegmentedTabs } from "../ui/animated-tabs";

const sortOptions = [
  ["recent", "Terakhir diubah"], ["oldest", "Terlama diubah"], ["title", "Judul A–Z"], ["title-desc", "Judul Z–A"],
] as const;

const statusIcons: Readonly<Partial<Record<string, LucideIcon>>> = {
  "": Layers, published: Globe, scheduled: CalendarClock, draft: FilePenLine, archived: Archive, trash: Trash2,
};

type StatusTab = { id: string; label: string; englishLabel: string; href: string; active: boolean; count: number };

export function PostStatusTabs({ items }: { items: StatusTab[] }) {
  const en = useDashboardEnglish();
  return <SegmentedTabs data-tour="posts-tabs" group="posts-status" label={en ? "Article status" : "Status artikel"}
    value={items.find(tab => tab.active)?.id ?? ""}
    items={items.map(tab => ({
      id: tab.id, icon: statusIcons[tab.id], href: tab.href, prefetch: false,
      label: en ? tab.englishLabel : tab.label, count: tab.count,
    }))} />;
}

export function PostFilters({ children, filterFormKey, q, sort, view, canCreate, activeFilters }:
  { children: ReactNode; filterFormKey: string; q?: string; sort: string; view: DataLayout; canCreate: boolean;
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
    <div data-tour="posts-toolbar" className="flex flex-wrap items-center justify-between gap-3">
      <form key={filterFormKey} method="get" action="/admin/posts" className="relative min-w-0 flex-1 basis-48" onSubmit={(event) => {
        event.preventDefault();
        update({ q: search.current?.value ?? "" });
      }}>
        <SearchBox label={en ? "Search articles" : "Cari artikel"} placeholder={en ? "Title or permalink" : "Judul atau permalink"}
          initial={q} inputRef={search} pending={pending} testId="posts-search" onSearch={value => update({ q: value })} />
      </form>
      <div data-testid="posts-toolbar-actions" className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <LayoutSwitch value={view} onChange={(layout) => {
          const value = search.current?.value ?? "";
          update({ view: layout, q: value });
        }} />
        <DataPopup label="Filter" icon="filter" triggerClass={collectionToolbarOutline} sheet fitContent testId="posts-filter-trigger">{(close) => <form key={filterFormKey} className="space-y-3" onSubmit={(event) => apply(event, close)}>
          {children}
          <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-3">
            <Button variant="ghost" onClick={() => {
              update({ status: "", categoryId: "", tagId: "", seriesId: "", authorId: "", language: "", permalink: "", q: search.current?.value ?? "" });
              close();
            }}>Reset</Button>
            <Button type="submit">Terapkan filter</Button>
          </div>
        </form>}</DataPopup>
        <SortMenu value={sort} options={sortOptions} onChange={(value) => update({ sort: value, q: search.current?.value ?? "" })} />
        {canCreate && <Button asChild className={collectionToolbarButton}><Link data-tour="posts-create" href="/admin/posts/new"><Icon name="plus" />{en ? "Write article" : "Tulis artikel"}</Link></Button>}
      </div>
    </div>
    {updating && <span role="status" className="sr-only">{en ? "Updating articles…" : "Memperbarui artikel…"}</span>}
    <FilterChips filters={activeFilters} remove={id => update({ [id]: "", q: search.current?.value ?? "" })}
      reset={() => update({ status: "", categoryId: "", tagId: "", seriesId: "", authorId: "", language: "", permalink: "", q: search.current?.value ?? "" })} />
  </div>;
}
