"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DataPopup, LayoutSwitch, SortMenu, type DataLayout } from "../data-controls";
import { field } from "../client";

const sortOptions = [
  ["recent", "Terakhir diubah"], ["oldest", "Terlama diubah"], ["title", "Judul A–Z"], ["title-desc", "Judul Z–A"],
] as const;

export function PostFilters({ children, q, sort, view, trash, canCreate }:
  { children: ReactNode; q?: string; sort: string; view: DataLayout; trash: boolean; canCreate: boolean }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function restore() {
      clearTimeout(timer.current);
      if (search.current) search.current.value = new URLSearchParams(window.location.search).get("q") ?? "";
    }
    window.addEventListener("popstate", restore);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  function update(changes: Record<string, string>) {
    clearTimeout(timer.current);
    const query = new URLSearchParams(window.location.search);
    const previous = query.toString();
    query.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value.trim()) query.set(key, value.trim());
      else query.delete(key);
    }
    if (query.toString() === previous) router.refresh();
    else router.replace("/admin/posts?" + query, { scroll: false });
  }

  function apply(event: FormEvent<HTMLFormElement>, close: () => void) {
    event.preventDefault();
    const filters = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]));
    update({ ...filters, q: search.current?.value ?? "" });
    close();
  }

  return <div className="flex flex-wrap items-center justify-between gap-3">
    <form method="get" action="/admin/posts" className="relative min-w-0 flex-1 basis-48" onSubmit={(event) => {
      event.preventDefault();
      update({ q: search.current?.value ?? "" });
    }}>
      <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted"><Icon name="search" /></span>
      <input ref={search} type="search" className={field + " mt-0 max-w-sm pl-10"} name="q" aria-label="Cari artikel" maxLength={100}
        defaultValue={q} placeholder="Judul atau permalink" onChange={(event) => {
          clearTimeout(timer.current);
          if (!(event.nativeEvent instanceof InputEvent && event.nativeEvent.isComposing)) {
            const value = event.currentTarget.value;
            timer.current = setTimeout(() => update({ q: value }), 250);
          }
        }} onCompositionStart={() => clearTimeout(timer.current)}
        onCompositionEnd={(event) => {
          const value = event.currentTarget.value;
          timer.current = setTimeout(() => update({ q: value }), 250);
        }} />
    </form>
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
      <LayoutSwitch value={view} onChange={(layout) => {
        const value = search.current?.value ?? "";
        update({ view: layout, q: value });
      }} />
      <DataPopup label="Filter" icon="filter">{(close) => <form className="space-y-3" onSubmit={(event) => apply(event, close)}>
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
      <Button variant="outline" onClick={() => update({ trash: trash ? "" : "true", q: search.current?.value ?? "" })}>
        <Icon name={trash ? "articles" : "trash"} />{trash ? "Daftar artikel" : "Trash"}</Button>
      {canCreate && <Button asChild><Link href="/admin/posts/new"><Icon name="plus" />Tulis artikel</Link></Button>}
    </div>
  </div>;
}
