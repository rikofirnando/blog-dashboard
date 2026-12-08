/* eslint-disable @next/next/no-html-link-for-pages -- Public navigation uses document links. */

import { Icon } from "@/components/ui/icon";
import { ThemeGlyphs, themeButtonClass } from "@/components/ui/theme-glyphs";

export type Locale = "id" | "en";
export const formatDate = (value: Date | string | null, locale: Locale) => value
  ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "";

export function Shell({ locale = "id", categories = [], children }:
  { locale?: Locale; categories?: { slug: string; name: string }[]; children: React.ReactNode }) {
  const en = locale === "en";
  return <div lang={locale} className="public-shell min-h-screen">
    <a className="sr-only focus:not-sr-only focus:my-2 focus:inline-block" href="#main">{en ? "Skip to content" : "Lewati ke konten"}</a>
    <header data-public-header className="public-header grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-rule py-4 lg:grid-cols-[minmax(10rem,1fr)_auto_auto] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <a className="font-display text-xl font-bold text-accent lg:col-start-1 lg:row-start-1" href="/">Blog Dashboard</a>
      <nav aria-label={en ? "Main navigation" : "Navigasi utama"}
        className="col-span-2 row-start-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm sm:gap-x-4 lg:col-span-1 lg:col-start-2 lg:row-start-1">
        <a className="public-nav-control" href="/articles">{en ? "Articles" : "Artikel"}</a>
        <details name="public-nav" className="sm:relative">
          <summary className="public-nav-control list-none">{en ? "Categories" : "Kategori"}
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 fill-none stroke-current" strokeWidth="1.5"><path d="m4 6 4 4 4-4" /></svg>
          </summary>
          <div className="public-nav-panel w-56">
            {categories.length ? <ul className="max-h-[50dvh] overflow-auto">
              {categories.map(({ slug, name }) => <li key={slug}>
                <a className="public-nav-control w-full justify-start" href={"/category/" + slug}>{name}</a>
              </li>)}
            </ul> : <p className="px-2 py-1 text-muted">{en ? "No categories yet." : "Belum ada kategori."}</p>}
          </div>
        </details>
        <a className="public-nav-control" href={en ? "/about?lang=en" : "/about"}>{en ? "About" : "Tentang"}</a>
        <div className="flex min-w-0 items-center gap-1 max-[480px]:basis-full max-[480px]:justify-center"><a className="public-nav-control" href={en ? "/portofolio?lang=en" : "/portofolio"}>{en ? "Portfolio" : "Portofolio"}</a>
        <div data-public-search className="flex min-w-0 items-center">
          <button type="button" data-search-toggle className="public-nav-control" aria-expanded="false" aria-controls="navbar-search" aria-label={en ? "Open article search" : "Buka pencarian artikel"}>
            <Icon name="search" />
          </button>
          <form action="/search" method="get" role="search" aria-label={en ? "Site search" : "Pencarian blog"}
            id="navbar-search" className="public-search-form">
            {en && <input type="hidden" name="lang" value="en" />}
            <input type="search" name="q" required maxLength={100} aria-label={en ? "Article keyword" : "Kata kunci artikel"}
              placeholder={en ? "Search articles / blog" : "Cari artikel / blog"} className="min-w-0 flex-1 bg-transparent px-2 py-1 outline-focus" />
            <button type="reset" className="public-nav-control" aria-label={en ? "Clear search" : "Hapus kata kunci"}>×</button>
            <button className="public-nav-control" type="submit" aria-label={en ? "Search" : "Cari"}><Icon name="search" /></button>
          </form>
        </div></div>
      </nav>
      <div className="col-start-2 row-start-1 flex items-center gap-2 justify-self-end lg:col-start-3">
        <details name="public-nav" data-public-translate translate="no" className="notranslate sm:relative">
          <summary className={themeButtonClass + " public-translate-trigger"} aria-label={en ? "Translate" : "Terjemahkan"} title={en ? "Translate" : "Terjemahkan"}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth="1.5">
              <circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" />
            </svg>
          </summary>
          <div className="public-nav-panel w-72 space-y-2 text-sm px-3 py-3">
            <div className="flex items-center gap-2">
              <div data-translate-picker className="min-w-0 flex-1 empty:hidden" />
              <button className="shrink-0 rounded-md border border-rule px-2 py-1.5 font-medium hover:bg-[var(--color-hover)]"
                type="button" data-translate-reset>{en ? "Original text" : "Teks Asli"}</button>
            </div>
            <p data-translate-status role="status" className="empty:hidden text-xs text-muted" />
            <a data-translate-fallback href="https://translate.google.com/?op=websites" target="_blank" rel="noopener noreferrer"
              className="text-xs text-accent underline">{en ? "Open in Google Translate" : "Buka di Google Translate"}</a>
          </div>
        </details>
        <button type="button" data-blog-theme className={themeButtonClass} aria-pressed={false}
          aria-label={en ? "Toggle theme" : "Ganti tema"} title={en ? "Toggle theme" : "Ganti tema"}>
          <ThemeGlyphs />
        </button>
      </div>
    </header>
    <button type="button" data-scroll-top className="public-scroll-top fixed z-40 grid size-11 place-items-center rounded-full border border-rule bg-card text-accent shadow-md focus-visible:outline-focus"
      aria-label={en ? "Back to top" : "Kembali ke atas"} title={en ? "Back to top" : "Kembali ke atas"}><Icon name="up" /></button>
    <main id="main" tabIndex={-1}>{children}</main>
    <footer className="mt-10 flex flex-wrap gap-5 border-t border-rule py-6 text-sm">
      <a className="underline" href="/rss.xml">RSS</a><a className="underline" href="/atom.xml">Atom</a>
      <a className="underline" href="/privacy">{en ? "Privacy" : "Privasi"}</a>
      <a className="underline" href="https://learnwithriko.my.id">learnwithriko.my.id</a>
    </footer>
  </div>;
}
