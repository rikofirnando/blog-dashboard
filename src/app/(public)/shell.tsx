/* eslint-disable @next/next/no-html-link-for-pages -- Public navigation uses document links. */

import { Icon } from "@/components/ui/icon";
import { ThemeGlyphs, themeButtonClass } from "@/components/ui/theme-glyphs";

export type Locale = "id" | "en";
export const formatDate = (value: Date | string | null, locale: Locale) => value
  ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "";

export function Shell({ locale = "id", categories = [], children }:
  { locale?: Locale; categories?: { slug: string; name: string }[]; children: React.ReactNode }) {
  const en = locale === "en";
  const links = [
    ["/articles", "Artikel", "Articles"], ["/category", "Kategori", "Categories"],
    ["/about", "Tentang", "About"], ["/portofolio", "Portofolio", "Portfolio"],
    ["/feedback", "Feedback", "Feedback"], ["/mau-iklan", "Mau Iklan", "Advertise"],
  ];
  const localized = (href: string) => en && href !== "/articles" && href !== "/category" ? href + "?lang=en" : href;
  return <div lang={locale} className="public-shell min-h-screen">
    <a className="sr-only focus:not-sr-only focus:my-2 focus:inline-block" href="#main">{en ? "Skip to content" : "Lewati ke konten"}</a>
    <header data-public-header className="public-header public-header-grid border-b border-rule py-3">
      <a className="font-display text-lg font-bold text-accent" href="/">Blog Dashboard</a>
      <nav aria-label={en ? "Main navigation" : "Navigasi utama"}
        className="public-header-nav flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm">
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
        {links.slice(2).map(([href, id, label]) => <a key={href} className="public-nav-control" href={localized(href)}>{en ? label : id}</a>)}
      </nav>
      <div className="public-header-tools flex min-w-0 items-center justify-end gap-2">
        <div data-public-search className="min-w-0 flex-1">
          <form action="/search" method="get" role="search" aria-label={en ? "Site search" : "Pencarian blog"}
            id="navbar-search" className="public-inline-search flex min-h-9 items-center rounded-lg border border-rule bg-card text-sm">
            {en && <input type="hidden" name="lang" value="en" />}
            <input type="search" name="q" required maxLength={100} aria-label={en ? "Article keyword" : "Kata kunci artikel"}
              placeholder={en ? "Search articles / blog" : "Cari artikel / blog"} className="min-w-0 flex-1 bg-transparent px-2 py-1 outline-focus" />
            <button type="reset" className="public-nav-control" aria-label={en ? "Clear search" : "Hapus kata kunci"}>×</button>
            <button className="public-nav-control" type="submit" aria-label={en ? "Search blog" : "Cari di blog"}><Icon name="search" /></button>
          </form>
        </div>
        <details name="public-nav" data-public-translate translate="no" className="notranslate sm:relative">
          <summary className={themeButtonClass + " public-translate-trigger"} aria-label={en ? "Translate" : "Terjemahkan"} title={en ? "Translate" : "Terjemahkan"}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth="1.5">
              <circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" />
            </svg>
          </summary>
          <div className="public-nav-panel w-72 space-y-3 px-4 py-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <strong>{en ? "Language" : "Bahasa"}</strong>
              <span data-current-language className="rounded-md bg-[var(--color-hover)] px-2 py-1 font-semibold text-accent">{locale.toUpperCase()}</span>
            </div>
            <div className="flex items-center gap-2">
              {[["id", "Indonesia"], ["en", "English"]].map(([code, label]) => <button type="button" data-translate-language={code} key={code}
                aria-pressed={locale === code} className="flex flex-1 items-center gap-1.5 rounded-lg border border-rule px-2 py-2 text-xs font-medium hover:bg-[var(--color-hover)] aria-pressed:border-accent aria-pressed:text-accent">
                <span className="rounded bg-paper px-1.5 py-1 font-bold">{code.toUpperCase()}</span>{label}
              </button>)}
            </div>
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
    <footer className="mt-12 rounded-t-card border-x border-t border-rule bg-card text-sm">
      <div className="grid gap-7 px-5 py-8 sm:grid-cols-[1.2fr_1fr_1fr] sm:px-8">
        <div className="space-y-2"><a href="/" className="font-display text-lg font-bold text-accent">Blog Dashboard</a>
          <p className="max-w-xs leading-relaxed text-muted">{en ? "Notes and guides on technology, networking, and learning." : "Catatan dan panduan tentang teknologi, jaringan, dan proses belajar."}</p>
        </div>
        <nav aria-label={en ? "Footer navigation" : "Navigasi footer"} className="space-y-2">
          <h2 className="font-semibold">{en ? "Explore" : "Jelajahi"}</h2>
          <ul className="grid grid-cols-2 gap-2">{links.map(([href, id, label]) => <li key={href}><a className="text-muted hover:text-accent hover:underline" href={href === "/category" ? "/#categories" : localized(href)}>{en ? label : id}</a></li>)}</ul>
        </nav>
        <nav aria-label={en ? "Feeds and information" : "Feed dan informasi"} className="space-y-2">
          <h2 className="font-semibold">{en ? "Feeds and information" : "Feed dan informasi"}</h2>
          <ul className="grid gap-2">{[["/rss.xml", "RSS"], ["/atom.xml", "Atom"], ["/privacy", en ? "Privacy" : "Privasi"], ["https://learnwithriko.my.id", "learnwithriko.my.id"]].map(([href, label]) =>
            <li key={href}><a className="text-muted hover:text-accent hover:underline" href={href}>{label}</a></li>)}</ul>
        </nav>
      </div>
      <p className="border-t border-rule px-5 py-4 text-xs text-muted sm:px-8">© {new Date().getFullYear()} Blog Dashboard</p>
    </footer>
  </div>;
}
