"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Skeleton } from "./ui/skeleton";
import { Command } from "cmdk";
import { FileText, PenLine, Search, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { dashboardShortcutKeys } from "./keyboard-shortcuts";
import { adminNavigation, type AdminAccess } from "./navigation";

type Article = { id: string; title: string; permalink: string };
type ArticleResult = { query: string; articles: Article[]; failed?: boolean };

export function CommandPalette({ access, english, drawerOpen }: {
  access: AdminAccess; english: boolean; drawerOpen: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<ArticleResult>();
  const [attempt, retry] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const query = search.trim();
  const searchArticles = query.length >= 2;
  const currentResult = searchArticles && result?.query === query ? result : undefined;
  const label = english ? "Search pages and articles" : "Cari halaman dan artikel";

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setSearch("");
      setResult(undefined);
    }
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented || drawerOpen || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== dashboardShortcutKeys.search ||
        (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("[data-rich-editor], .editor-text, textarea, [role=textbox]"))) ||
        document.querySelector('[role="dialog"][data-state="open"]')) return;
      event.preventDefault();
      document.querySelectorAll<HTMLElement>("[popover]:popover-open").forEach(panel => panel.hidePopover());
      setOpen(true);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [drawerOpen]);

  useEffect(() => {
    if (!open || !searchArticles) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, limit: "6" });
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/admin/posts?${params}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const articles: Article[] = await response.json();
        if (!controller.signal.aborted) setResult({ query, articles });
      } catch {
        if (!controller.signal.aborted) setResult({ query, articles: [], failed: true });
      }
    }, 300);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query, searchArticles, attempt]);

  function navigate(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  const pages = adminNavigation(access).flatMap(({ links }) => links);
  const actions = [
    { allowed: access.createPost, href: "/admin/posts/new", label: english ? "Write an article" : "Tulis artikel", Icon: PenLine },
    { allowed: access.uploadMedia, href: "/admin/media?upload=true", label: english ? "Upload media" : "Unggah media", Icon: Upload },
  ].filter(({ allowed }) => allowed);

  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Trigger asChild>
      <Button data-tour="dashboard-search" variant="outline" className="dashboard-search-trigger" data-testid="admin-command-palette-button"
        title={label} aria-label={label} aria-keyshortcuts="Control+K Meta+K">
        <Search aria-hidden size={17} />
        <span>{english ? "Search…" : "Cari…"}</span>
        <kbd>Ctrl / ⌘ K</kbd>
      </Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="dashboard-overlay" />
      <Dialog.Content className="dashboard-palette" onOpenAutoFocus={(event) => {
        event.preventDefault();
        searchInput.current?.focus();
      }}>
        <Dialog.Title className="sr-only">{label}</Dialog.Title>
        <Dialog.Description className="sr-only">{english ? "Use the arrow keys and Enter to select an item." : "Gunakan tombol panah dan Enter untuk memilih hasil."}</Dialog.Description>
        <Command label={label} loop filter={(value, term, keywords) =>
          value.startsWith("article:") || keywords?.some((keyword) => keyword.toLowerCase().includes(term.trim().toLowerCase())) ? 1 : 0}>
          <div className="dashboard-palette-input">
            <Search aria-hidden size={18} />
            <Command.Input ref={searchInput} value={search} onValueChange={(value) => {
              setSearch(value);
              if (value.trim() !== query) setResult(undefined);
            }} maxLength={100} placeholder={english ? "Search pages and articles…" : "Cari halaman dan artikel…"}
              autoComplete="off" spellCheck={false} data-testid="admin-command-palette-input" />
            {search && <Button variant="ghost" data-testid="admin-search-clear-button" onClick={() => {
              setSearch(""); setResult(undefined); searchInput.current?.focus();
            }}>{english ? "Clear" : "Hapus"}</Button>}
            <Dialog.Close asChild>
              <Button variant="ghost" data-testid="admin-search-close-button" title={english ? "Close search" : "Tutup pencarian"} aria-label={english ? "Close search" : "Tutup pencarian"} className="dashboard-toolbar-icon"><X aria-hidden size={17} /></Button>
            </Dialog.Close>
          </div>
          <Command.List className="dashboard-palette-list">
            <Command.Group heading={english ? "Pages" : "Halaman"}>
              {pages.map(({ href, text, en, Icon }) => <Command.Item key={href} value={href} keywords={[text, en]} onSelect={() => navigate(href)}>
                <Icon aria-hidden size={17} />{english ? en : text}
              </Command.Item>)}
            </Command.Group>
            {!!actions.length && <Command.Group heading={english ? "Actions" : "Aksi"}>
              {actions.map(({ href, label: text, Icon }) => <Command.Item key={href} value={href} keywords={[text]} onSelect={() => navigate(href)}>
                <Icon aria-hidden size={17} />{text}
              </Command.Item>)}
            </Command.Group>}
            {!!currentResult?.articles.length && <Command.Group heading={english ? "Articles" : "Artikel"}>
              {currentResult.articles.map(({ id, title, permalink }) => <Command.Item key={id} value={`article:${id}`}
                onSelect={() => navigate(`/admin/posts/${id}`)}>
                <FileText aria-hidden size={17} /><span className="min-w-0 break-words">{title || permalink}</span>
              </Command.Item>)}
            </Command.Group>}
            {searchArticles && !currentResult && <Command.Loading aria-busy="true">
              <span className="sr-only">{english ? "Searching articles…" : "Mencari artikel…"}</span>
              <div aria-hidden="true" className="grid gap-2 p-2"><Skeleton className="h-8" /><Skeleton className="h-8" /></div>
            </Command.Loading>}
            {currentResult?.failed && <p role="status">{english ? "Unable to load articles." : "Artikel gagal dimuat."}
              <Button variant="outline" data-testid="admin-search-retry-button" onClick={() => {
                setResult(undefined); retry(n => n + 1); searchInput.current?.focus();
              }}>{english ? "Try again" : "Coba lagi"}</Button></p>}
            {(!searchArticles || (currentResult && !currentResult.failed)) &&
              <Command.Empty>{english ? `No results for “${query}”` : `Tidak ada hasil untuk “${query}”`}</Command.Empty>}
          </Command.List>
        </Command>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
