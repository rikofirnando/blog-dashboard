import { Icon } from "@/components/ui/icon";
import { ThemeGlyphs, themeButtonClass } from "@/components/ui/theme-glyphs";
import { portfolioDomain, portfolioUrl, socials } from "@/lib/site-social";
import { blogBrand } from "@/lib/public-seo";
import { Newsletter } from "./newsletter";
import { SearchBar } from "./public-ui";

export type Locale = "id" | "en";
type Category = { slug: string; name: string; count?: number };

export const formatDate = (value: Date | string | null, locale: Locale) => value
  ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "";

const links = [
  ["/articles", "Artikel", "Articles"], ["/category", "Kategori", "Categories"],
  ["/latihan", "Latihan", "Practice"], ["/about", "Tentang", "About"],
  ["/feedback", "Feedback", "Feedback"], ["/mau-iklan", "Mau Iklan", "Advertise"],
] as const;

export function Shell({ locale = "id", categories = [], total, email, newsletter = true, currentPath = "", localeLinks, themeControl, children }: {
  locale?: Locale; categories?: Category[]; total?: number; email?: string; newsletter?: boolean; currentPath?: string; localeLinks?: Record<Locale, string>; themeControl?: React.ReactNode; children: React.ReactNode;
}) {
  const en = locale === "en";
  const localized = (href: string) => en ? href.replace(/^(.*?)(#.*)?$/, "$1?lang=en$2") : href;
  const articles = /^\/(articles|category|tag)(\/|$)/.test(currentPath);
  const popular = [...categories].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 8);
  const navLink = (href: string, label: string) => <a className="public-nav-control" href={localized(href)}
    data-testid={href === "/latihan" ? "public-practice-navigation-link" : undefined}
    aria-current={href === currentPath ? "page" : undefined}>{label}</a>;
  return <div lang={locale} className="public-shell">
    <a className="public-skip sr-only focus:not-sr-only" href="#main">{en ? "Skip to content" : "Lewati ke konten"}</a>
    <header data-public-header data-testid="public-site-header" className="public-header">
      <div className="public-container public-header-inner">
        <a className="public-brand" href={localized("/")} aria-current={currentPath === "/" ? "page" : undefined}>
          <span className="public-brand-icon"><Icon name="network" /></span><span>{blogBrand}<span className="public-brand-blog">Blog</span></span>
        </a>
        <details data-mobile-menu className="public-mobile-menu">
          <summary className="public-nav-control" aria-controls="public-main-navigation" aria-label={en ? "Navigation menu" : "Menu navigasi"}><Icon name="menu" /></summary>
        </details>
        <nav id="public-main-navigation" aria-label={en ? "Main navigation" : "Navigasi utama"} className="public-main-nav">
          <div className="public-drawer-search"><SearchBar locale={locale} testId="public-drawer-search" params={en ? { lang: "en" } : undefined} /></div>
          <a className="public-nav-control public-home-link" href={localized("/")} data-testid="public-home-navigation-link"
            aria-label={en ? "Home" : "Beranda"} title={en ? "Home" : "Beranda"} aria-current={currentPath === "/" ? "page" : undefined}>
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" />
            </svg><span className="lg:hidden">{en ? "Home" : "Beranda"}</span>
          </a>
          <div className="public-articles" data-section-active={articles || undefined}>
            <a className="public-nav-control" href={localized("/articles")} aria-current={currentPath === "/articles" ? "page" : undefined}>{en ? "Articles" : "Artikel"}</a>
            <details data-public-disclosure className="public-category-menu">
              <summary className="public-nav-control" aria-haspopup="menu" aria-label={en ? "Articles" : "Artikel"} data-testid="public-articles-trigger">
                <span className="lg:hidden">{en ? "Articles" : "Artikel"}</span><Icon name="chevron" small />
              </summary>
              <div className="public-nav-panel public-category-panel" role="menu">
                <a role="menuitem" className="public-nav-control" href={localized("/articles")}>{en ? "All articles" : "Semua artikel"}<span className="public-count">{total ?? categories.reduce((n,c) => n + (c.count ?? 0), 0)}</span></a>
              {categories.length > 0 && <ul className="max-h-[50dvh] overflow-auto">
                {categories.map(({ slug, name, count }) => <li role="none" key={slug}><a role="menuitem" className="public-nav-control" href={localized("/category/" + slug)}
                  aria-current={currentPath === "/category/" + slug ? "page" : undefined}><Icon name="folder" />
                  <span className="min-w-0 flex-1 break-words">{name}</span>{count !== undefined && <span className="public-count">{count}</span>}
                </a></li>)}
              </ul>}
                <a role="menuitem" className="public-nav-control" href={localized("/category")}>{en ? "Browse by category" : "Jelajahi per kategori"} <Icon name="arrow" small /></a>
              </div>
            </details>
          </div>
          {links.slice(2).map(([href, id, label]) => <div key={href} className={href === "/mau-iklan" ? "lg:hidden" : undefined}>{navLink(href, en ? label : id)}</div>)}
        </nav>
        <div className="public-header-tools">
          <details data-public-disclosure className="public-header-search">
            <summary className={themeButtonClass} data-testid="public-search-trigger" aria-keyshortcuts="Control+k Meta+k" aria-label={en ? "Search articles" : "Cari artikel"}><Icon name="search" /></summary>
            <div className="public-nav-panel"><SearchBar locale={locale} compact testId="public-header-search" params={en ? { lang: "en" } : undefined} /></div>
          </details>
          <details data-public-disclosure data-public-translate={localeLinks ? undefined : true} translate="no" className="notranslate relative">
            <summary className="public-translate-trigger" title={en ? "Translate" : "Terjemahkan"} data-testid="public-language-trigger">
              <Icon name="globe" /><span data-current-language>{locale.toUpperCase()}</span><Icon name="chevron" small />
            </summary>
            <div className="public-nav-panel public-language-panel text-sm">
              {(["id","en"] as const).map(code => {
                const label = <><svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
                  <rect width="20" height="14" fill="white" />
                  {code === "id" ? <path fill="#df1229" d="M0 0h20v7H0z"/> : <>
                    <path stroke="#bc1635" d="M0 .5h20M0 2.6h20M0 4.8h20M0 7h20M0 9.2h20M0 11.4h20M0 13.5h20"/>
                    <path fill="#18396d" d="M0 0h9v7.5H0z"/><path stroke="white" strokeDasharray="1 1" d="M1 2h7M2 4h6M1 6h7"/>
                  </>}
                </svg>{code === "id" ? "Bahasa Indonesia" : "English"}</>;
                return localeLinks ? <a key={code} href={localeLinks[code]} lang={code} aria-current={locale === code ? "page" : undefined}
                  data-testid={`public-language-${code}-link`}>{label}</a> :
                  <button key={code} type="button" lang={code} data-translate-language={code} aria-pressed={locale === code}
                    data-testid={`public-language-${code}-button`}>{label}</button>;
              })}
              {!localeLinks && <>
                <div className="grid gap-2 p-2">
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
          <a className="public-button public-primary public-ad-cta" href={localized("/mau-iklan")} aria-current={currentPath === "/mau-iklan" ? "page" : undefined}>{en ? "Advertise" : "Mau Iklan"}</a>
        </div>
      </div>
    </header>
    <button type="button" data-scroll-top className="public-scroll-top fixed z-40 grid size-11 place-items-center rounded-full border border-rule bg-card text-accent shadow-md"
      aria-label={en ? "Back to top" : "Kembali ke atas"}><Icon name="up" /></button>
    <main id="main" tabIndex={-1} className="public-container">{children}</main>
    {newsletter && <Newsletter en={en} />}
    <footer className="public-footer" data-testid="public-site-footer">
      <div className="public-container public-footer-grid">
        <div className="space-y-3">
          <a href={localized("/")} className="public-brand"><span className="public-brand-icon"><Icon name="network" /></span>{blogBrand}</a>
          <p className="max-w-xs text-muted">{en ? "Technical notes and friendly tutorials on networking, servers, virtualization, cloud, DevOps, QA, web and security." : "Catatan teknis dan tutorial santai seputar jaringan, server, virtualisasi, cloud, DevOps, QA, web, dan security."}</p>
          <a className="block text-accent" href={portfolioUrl} target="_blank" rel="noopener noreferrer">{portfolioDomain} ↗</a>
          <a className="block break-words text-accent" href={email ? "mailto:" + email : localized("/feedback")}>{email || (en ? "Send feedback" : "Kirim pesan via Feedback")}</a>
        </div>
        <nav aria-label={en ? "Categories" : "Kategori"}><h2>{en ? "Categories" : "Kategori"}</h2>
          <ul>{popular.map(({ slug, name }) => <li key={slug}><a href={localized("/category/" + slug)}>{name}</a></li>)}
            {!popular.length && <li><a href={localized("/category")}>{en ? "All categories" : "Semua kategori"}</a></li>}</ul>
        </nav>
        <nav aria-label={en ? "Explore" : "Jelajahi"}><h2>{en ? "Explore" : "Jelajahi"}</h2>
          <ul>{[["/", "Beranda", "Home"], ["/articles", "Semua Artikel", "All articles"], ...links.slice(1,5),
            ["/mau-iklan", "Pasang Iklan", "Advertise"], ["/rss.xml", "RSS", "RSS"], ["/atom.xml", "Atom", "Atom"],
            ["/privacy", "Privasi", "Privacy"]].map(([href,id,label]) =>
              <li key={href}><a href={href.endsWith(".xml") ? href : localized(href)} data-testid={href === "/latihan" ? "public-practice-footer-link" : undefined}>{en ? label : id}</a></li>)}</ul>
        </nav>
        <nav aria-label={en ? "Connect" : "Terhubung"}><h2>{en ? "Connect" : "Terhubung"}</h2>
          <ul><li><a href={portfolioUrl} target="_blank" rel="noopener noreferrer">Portfolio ({portfolioDomain})</a></li>
            {socials.map(([key,label,url]) => <li key={key}><a href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a></li>)}</ul>
        </nav>
      </div>
      <div className="public-container public-footer-bottom">
        <p>© {new Date().getFullYear()} {blogBrand}. {en ? "All rights reserved." : "Hak cipta dilindungi."}</p><span>Indonesia</span>
      </div>
      <svg aria-hidden="true" className="public-container public-watermark" viewBox="0 0 1100 175">
        <text x="550" y="150" textAnchor="middle" textLength="1080" lengthAdjust="spacingAndGlyphs">learnwithriko</text>
      </svg>
    </footer>
  </div>;
}
