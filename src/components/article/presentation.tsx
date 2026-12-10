import type { ArticlePresentation } from "@/lib/preview-input";

function deferredPlayers(html: string) {
  return html.replace(/<iframe\b([^>]*?)\bsrc="(https:\/\/(?:www\.youtube-nocookie\.com|player\.vimeo\.com)\/[^"]+)"([^>]*)>/g,
    '<iframe hidden $1data-player="$2"$3>');
}

export function ArticleView({ data, locale = data.language, deferEmbeds = false, publication, author, share, reactions, afterShare }: { data: ArticlePresentation; locale?: "id" | "en"; deferEmbeds?: boolean;
  publication?: { value: string; label: string }; author?: { name: string; href: string }; share?: React.ReactNode; reactions?: React.ReactNode; afterShare?: React.ReactNode }) {
  return <article lang={data.language} data-article-presentation className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
    <header className={share ? "mb-7" : "mb-7 border-b border-rule pb-5"}>
      <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{data.title}</h1>
      <p className="mt-3 flex flex-wrap gap-x-3 text-sm text-muted">{publication && <time dateTime={publication.value}>{publication.label}</time>}<span>{data.readingMinutes} {locale === "id" ? "menit baca" : "min read"}</span></p>
      {author && <p className="mt-2 text-sm">{locale === "id" ? "Oleh" : "By"}: <a className="font-semibold text-accent underline" href={author.href}>{author.name}</a></p>}
      {share && <><hr className="my-4 border-rule" />{share}</>}
    </header>
    {data.cover && <picture><img src={data.cover.url} alt={data.cover.alt} width={data.cover.width ?? 1200} height={data.cover.height ?? 630}
      loading="lazy" decoding="async" className="mb-6 h-auto max-w-full rounded-card" /></picture>}
    <div className="article-body overflow-x-auto" data-article-body dangerouslySetInnerHTML={{ __html: deferEmbeds ? deferredPlayers(data.html) : data.html }} />
    {share && <div className="mt-8 grid gap-4 rounded-card border border-rule bg-card p-4">{reactions}{share}</div>}
    {afterShare}
  </article>;
}
