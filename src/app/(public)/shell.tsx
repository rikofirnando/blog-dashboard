import { Icon } from "@/components/ui/icon";
import { ThemeGlyphs, themeButtonClass } from "@/components/ui/theme-glyphs";
import { portfolioDomain, portfolioUrl, SearchBar } from "./public-ui";

export type Locale = "id" | "en";
type Category = { slug: string; name: string; count?: number };

export const formatDate = (value: Date | string | null, locale: Locale) => value
  ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "";

const links = [
  ["/articles", "Artikel", "Articles"], ["/category", "Kategori", "Categories"],
  ["/latihan", "Latihan", "Practice"], ["/about", "Tentang", "About"],
  ["/feedback", "Feedback", "Feedback"], ["/mau-iklan", "Mau Iklan", "Advertise"],
] as const;

export function Shell({ locale = "id", categories = [], currentPath = "", localeLinks, themeControl, children }: {
  locale?: Locale; categories?: Category[]; currentPath?: string; localeLinks?: Record<Locale, string>; themeControl?: React.ReactNode; children: React.ReactNode;
}) {
  const en = locale === "en";
  const localized = (href: string) => en ? href.replace(/^(.*?)(#.*)?$/, "$1?lang=en$2") : href;
  const popular = [...categories].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 5);
  const navLink = (href: string, label: string) => <a className="public-nav-control" href={localized(href)}
    data-testid={href === "/latihan" ? "public-practice-navigation-link" : undefined}
    aria-current={href === currentPath ? "page" : undefined}>{label}</a>;
  return <div lang={locale} className="public-shell">
    <a className="public-skip sr-only focus:not-sr-only" href="#main">{en ? "Skip to content" : "Lewati ke konten"}</a>
    <header data-public-header data-testid="public-site-header" className="public-header">
      <div className="public-container public-header-inner">
        <a className="public-brand" href={localized("/")} aria-current={currentPath === "/" ? "page" : undefined}>
          <span className="public-brand-icon"><Icon name="network" /></span><span>Learn with Riko<span className="public-brand-blog">Blog</span></span>
        </a>
        <details data-mobile-menu className="public-mobile-menu">
          <summary className="public-nav-control" aria-controls="public-main-navigation" aria-label={en ? "Navigation menu" : "Menu navigasi"}><Icon name="menu" /></summary>
        </details>
        <nav id="public-main-navigation" aria-label={en ? "Main navigation" : "Navigasi utama"} className="public-main-nav">
          <div className="public-drawer-search"><SearchBar locale={locale} testId="public-drawer-search" params={en ? { lang: "en" } : undefined} /></div>
          {navLink(links[0][0], en ? links[0][2] : links[0][1])}
          <details data-public-disclosure className="public-category-menu">
            <summary className="public-nav-control" data-section-active={currentPath.startsWith("/category") || undefined}>
              {en ? "Categories" : "Kategori"}<Icon name="chevron" small />
            </summary>
            <div className="public-nav-panel public-category-panel">
              {navLink(links[1][0], en ? "All categories" : "Semua Kategori")}
              {categories.length > 0 && <ul className="max-h-[50dvh] overflow-auto">
                {categories.map(({ slug, name, count }) => <li key={slug}><a className="public-nav-control" href={localized("/category/" + slug)}
                  aria-current={currentPath === "/category/" + slug ? "page" : undefined}><Icon name="folder" />
                  <span className="min-w-0 flex-1 break-words">{name}</span>{count !== undefined && <span className="public-count">{count}</span>}
                </a></li>)}
              </ul>}
            </div>
          </details>
          {links.slice(2).map(([href, id, label]) => <div key={href}>{navLink(href, en ? label : id)}</div>)}
        </nav>
        <div className="public-header-tools">
          <div className="public-header-search"><SearchBar locale={locale} compact testId="public-header-search" params={en ? { lang: "en" } : undefined} /></div>
          <details data-public-disclosure data-public-translate={localeLinks ? undefined : true} translate="no" className="notranslate relative">
            <summary className={themeButtonClass + " public-translate-trigger"} aria-label={en ? "Translate" : "Terjemahkan"}>
              <Icon name="globe" />
            </summary>
            <div className="public-nav-panel public-language-panel space-y-3 p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <strong>{en ? "Language" : "Bahasa"}</strong>
                <span data-current-language className="public-count">{locale.toUpperCase()}</span>
              </div>
              {localeLinks ? <div className="flex flex-wrap items-center gap-2">
                {(["id", "en"] as const).map((code) => <a key={code} href={localeLinks[code]} lang={code}
                  aria-current={locale === code ? "page" : undefined} className="public-button public-secondary flex-1"
                  data-testid={`public-language-${code}-link`}>{code === "id" ? "Indonesia" : "English"}</a>)}
              </div> : <>
                <div className="flex flex-wrap items-center gap-2">
                  {[["id", "Indonesia"], ["en", "English"]].map(([code, label]) => <button type="button" data-translate-language={code} key={code}
                    aria-pressed={locale === code} className="public-button public-secondary flex-1">{label}</button>)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div data-translate-picker className="min-w-0 flex-1 empty:hidden" />
                  <button className="public-button public-secondary" type="button" data-translate-reset>{en ? "Original text" : "Teks Asli"}</button>
                </div>
                <p data-translate-status role="status" className="empty:hidden text-xs text-muted" />
                <a data-translate-fallback href="https://translate.google.com/?op=websites" target="_blank" rel="noopener noreferrer"
                  className="text-xs text-accent underline">{en ? "Open in Google Translate" : "Buka di Google Translate"}</a>
              </>}
            </div>
          </details>
          {themeControl ?? <button type="button" data-blog-theme className={themeButtonClass} aria-pressed={false}
            aria-label={en ? "Toggle theme" : "Ganti tema"}><ThemeGlyphs /></button>}
        </div>
      </div>
    </header>
    <button type="button" data-scroll-top className="public-scroll-top fixed z-40 grid size-11 place-items-center rounded-full border border-rule bg-card text-accent shadow-md"
      aria-label={en ? "Back to top" : "Kembali ke atas"}><Icon name="up" /></button>
    <main id="main" tabIndex={-1} className="public-container">{children}</main>
    <footer className="public-footer" data-testid="public-site-footer">
      <div className="public-container public-footer-grid">
        <div className="space-y-3">
          <a href={localized("/")} className="public-brand"><span className="public-brand-icon"><Icon name="network" /></span>Learn with Riko</a>
          <p className="max-w-xs text-muted">{en ? "Practical guides and field notes on technology, networking, and self-hosting." : "Panduan praktis dan catatan lapangan seputar teknologi, jaringan, dan self-hosting."}</p>
          <a href={portfolioUrl} className="public-pill"><Icon name="globe" small />{portfolioDomain}</a>
        </div>
        <nav aria-label={en ? "Explore" : "Jelajahi"}><h2>{en ? "Explore" : "Jelajahi"}</h2>
          <ul>{links.slice(0, 5).map(([href, id, label]) => <li key={href}><a href={localized(href)} data-testid={href === "/latihan" ? "public-practice-footer-link" : undefined}>{en ? label : id}</a></li>)}</ul>
        </nav>
        {popular.length > 0 && <nav aria-label={en ? "Popular categories" : "Kategori Populer"}><h2>{en ? "Popular categories" : "Kategori Populer"}</h2>
          <ul>{popular.map(({ slug, name }) => <li key={slug}><a href={localized("/category/" + slug)}>{name}</a></li>)}</ul>
        </nav>}
        <nav aria-label={en ? "Feeds and information" : "Feed & Informasi"}><h2>{en ? "Feeds and information" : "Feed & Informasi"}</h2>
          <ul>{[["/rss.xml", "RSS"], ["/atom.xml", "Atom"], ["/privacy", en ? "Privacy" : "Privasi"]].map(([href, label]) =>
            <li key={href}><a href={href}>{label}</a></li>)}</ul>
        </nav>
      </div>
      <div className="public-container public-footer-bottom">
        <p>© {new Date().getFullYear()} Learn with Riko</p>
        <div className="flex flex-wrap gap-2">
          <a className="public-button public-primary" href={localized("/feedback")}><Icon name="comment" small />{en ? "Send feedback" : "Kirim Feedback"}</a>
          <a className="public-button public-secondary" href={localized("/mau-iklan")}><Icon name="megaphone" small />{en ? "Advertise" : "Pasang Iklan"}</a>
        </div>
      </div>
    </footer>
  </div>;
}
