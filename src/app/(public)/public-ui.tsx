import { Icon, type IconName } from "@/components/ui/icon";
import type { Locale } from "./shell";

export function SearchBar({ locale, value = "", compact = false, testId, action = "/search", params = {} }: {
  locale: Locale; value?: string; compact?: boolean; testId?: string; action?: string; params?: Record<string, string>;
}) {
  const en = locale === "en";
  return <form action={action} role="search" aria-label={en ? "Search articles" : "Cari artikel"}
    data-public-search data-testid={testId} className={compact ? "public-search public-search-compact" : "public-search"}>
    {Object.entries(params).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    <span className="public-search-icon"><Icon name="search" /></span>
    <input name="q" type="search" maxLength={100} defaultValue={value} required={action === "/search"}
      aria-label={en ? "Article keyword" : "Kata kunci artikel"} placeholder={compact
        ? en ? "Search…" : "Cari…"
        : en ? "Search by topic or title…" : "Cari topik atau judul artikel…"} />
    <button type="button" data-search-clear className="public-search-clear" aria-label={en ? "Clear search" : "Hapus kata kunci"} hidden><Icon name="close" small /></button>
    <button type="submit" className={compact ? "public-nav-control public-search-submit" : "public-button public-primary public-search-submit"}
      aria-label={en ? "Search" : "Cari"}>{compact ? <Icon name="arrow" small /> : <>{en ? "Search" : "Cari"} <Icon name="arrow" small /></>}</button>
  </form>;
}

export function PageBanner({ icon, title, description, badge }: { icon: IconName; title: string; description: string; badge?: string }) {
  return <header className="public-banner public-motif">
    <div className="relative min-w-0">
      <span className="public-icon-tile"><Icon name={icon} /></span>
      <h1 className="public-title">{title}</h1>
      <p className="public-intro">{description}</p>
    </div>
    {badge && <span className="public-pill relative self-start tabular-nums sm:self-end">{badge}</span>}
  </header>;
}

export function SectionHeader({ id, icon, title, href, locale }: {
  id: string; icon: IconName; title: string; href?: string; locale: Locale;
}) {
  return <div className="public-section-header">
    <span className="public-icon-tile"><Icon name={icon} /></span>
    <h2 id={id}>{title}</h2>
    {href && <a href={href} className="public-arrow-link">{locale === "en" ? "View all" : "Lihat Semua"} <Icon name="arrow" small /></a>}
  </div>;
}

export function EmptyState({ title, description, reset }: {
  title: string; description?: string; reset?: { href: string; label: string };
}) {
  return <div className="public-empty">
    <span className="public-icon-tile"><Icon name="search" /></span>
    <p className="font-bold">{title}</p>
    {description && <p className="text-sm text-muted">{description}</p>}
    {reset && <a className="public-button public-secondary" href={reset.href}>{reset.label}</a>}
  </div>;
}

export const portfolioDomain = "learnwithriko.my.id";
export const portfolioUrl = "https://" + portfolioDomain;
export const blogTopics = [
  { icon: "check", id: "QA Automation", en: "QA Automation" },
  { icon: "code", id: "Linux & Self-Hosting", en: "Linux & Self-Hosting" },
  { icon: "globe", id: "Cloudflare & Networking", en: "Cloudflare & Networking" },
  { icon: "codeBlock", id: "Next.js & TypeScript", en: "Next.js & TypeScript" },
] satisfies { icon: IconName; id: string; en: string }[];
