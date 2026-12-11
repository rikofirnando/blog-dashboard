import { Icon } from "@/components/ui/icon";
import type { ArticlePresentation } from "@/lib/preview-input";

function deferredPlayers(html: string) {
  return html.replace(/<iframe\b([^>]*?)\bsrc="(https:\/\/(?:www\.youtube-nocookie\.com|player\.vimeo\.com)\/[^"]+)"([^>]*)>/g,
    '<iframe hidden $1data-player="$2"$3>');
}

export function ArticleView({ data, locale = data.language, deferEmbeds = false, publication, author, category, views, share, reactions, afterShare }: { data: ArticlePresentation; locale?: "id" | "en"; deferEmbeds?: boolean;
  publication?: { value: string; label: string }; author?: { name: string; href: string }; category?: { name: string; href: string }; views?: number | null; share?: React.ReactNode; reactions?: React.ReactNode; afterShare?: React.ReactNode }) {
  return <article lang={data.language} data-article-presentation className="public-article-view mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
    <header className={share ? "mb-7" : "mb-7 border-b border-rule pb-5"}>
      {category && <a className="public-pill mb-3" href={category.href}><Icon name="tag" small />{category.name}</a>}
      <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{data.title}</h1>
      <div className="public-article-meta mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
        {publication && <time className="inline-flex items-center gap-1.5" dateTime={publication.value}><Icon name="calendar" small />{publication.label}</time>}
        <span className="inline-flex items-center gap-1.5"><Icon name="clock" small />{data.readingMinutes} {locale === "id" ? "menit baca" : "min read"}</span>
        {views != null && <span className="inline-flex items-center gap-1.5"><Icon name="preview" small />
          {new Intl.NumberFormat(locale === "en" ? "en-GB" : "id-ID").format(views)} {locale === "en" ? "views" : "tayangan"}</span>}
        {author && <a className="public-pill" href={author.href}><Icon name="person" small />{author.name}</a>}
      </div>
      {share && <><hr className="my-4 border-rule" />{share}</>}
    </header>
    {data.cover && <picture><img src={data.cover.url} alt={data.cover.alt} width={data.cover.width ?? 1200} height={data.cover.height ?? 630}
      fetchPriority={deferEmbeds ? "high" : undefined} decoding="async" className="mb-6 h-auto max-w-full rounded-card" /></picture>}
    <div className="article-body article-reading" data-article-body dangerouslySetInnerHTML={{ __html: deferEmbeds ? deferredPlayers(data.html) : data.html }} />
    {share && <div className="mt-8 grid gap-4 rounded-card border border-rule bg-card p-4">{reactions}{share}</div>}
    {afterShare}
  </article>;
}
