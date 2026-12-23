import { stripEmDash } from "@/lib/display-text";
import { Icon } from "@/components/ui/icon";
import type { ArticlePresentation } from "@/lib/preview-input";

export function ArticleView({ topAd, bottomAd, data, locale = data.language, prioritizeCover = false, publication, author, category, views, share, reactions, afterShare }: { topAd?: React.ReactNode; bottomAd?: React.ReactNode; data: ArticlePresentation; locale?: "id" | "en"; prioritizeCover?: boolean;
  publication?: { value: string; label: string }; author?: { name: string; href: string }; category?: { name: string; href?: string }; views?: number | null; share?: React.ReactNode; reactions?: React.ReactNode; afterShare?: React.ReactNode }) {
  return <article lang={data.language} data-ui-language={locale} data-article-presentation className={`public-article-view min-w-0 w-full px-5 py-10 sm:px-8 sm:py-16 ${share ? "" : "mx-auto max-w-3xl"}`}>
    <header className={share ? "mb-7" : "mb-7 border-b border-rule pb-5"}>
      {category && (category.href
        ? <a className="public-pill mb-3" href={category.href}><Icon name="tag" small />{category.name}</a>
        : <span className="public-pill mb-3"><Icon name="tag" small />{category.name}</span>)}
      <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{stripEmDash(data.title)}</h1>
      <div className="public-article-meta mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
        {publication && <time className="inline-flex items-center gap-1.5" dateTime={publication.value}><Icon name="calendar" small />{publication.label}</time>}
        <span className="inline-flex items-center gap-1.5"><Icon name="clock" small />{data.readingMinutes} {locale === "id" ? "menit baca" : "min read"}</span>
        {views != null && <span className="inline-flex items-center gap-1.5"><Icon name="preview" small />
          {new Intl.NumberFormat(locale === "en" ? "en-GB" : "id-ID").format(views)} {locale === "en" ? "views" : "tayangan"}</span>}
        {author && <a className="public-pill" href={author.href}><Icon name="person" small />{author.name}</a>}
      </div>

    </header>
    {topAd}
    {data.cover && <picture><img src={data.cover.url} alt={data.cover.alt} width={data.cover.width ?? 1200} height={data.cover.height ?? 630}
      fetchPriority={prioritizeCover ? "high" : undefined} decoding="async" className="mb-6 h-auto max-w-full rounded-card" /></picture>}
    <div className="article-body article-reading" data-article-body dangerouslySetInnerHTML={{ __html: data.html }} />
    {bottomAd}
    {share && <div className="mt-8 grid gap-4">{reactions}{share}</div>}
    {afterShare}
  </article>;
}
