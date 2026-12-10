import { articleCover, type browsePosts } from "@/server/services/public-blog";
import { formatDate, type Locale } from "./shell";

import { searchHighlights } from "@/lib/search-highlight";

export const coverLinkClass = "block cursor-pointer transition-opacity hover:opacity-85 focus-visible:outline-focus motion-reduce:transition-none";

export function Highlights({ value }: { value: string }) {
  return <>{value.split(/(⟦[^⟧]+⟧)/u).map((word, index) => word.startsWith("⟦") && word.endsWith("⟧")
    ? <mark key={index} className="rounded-sm bg-[var(--color-mark-yellow)] px-0.5 text-ink">{word.slice(1, -1)}</mark> : word)}</>;
}

type Card = Pick<Awaited<ReturnType<typeof browsePosts>>["rows"][number],
  "id" | "title" | "permalink" | "language" | "publishedAt" | "readingMinutes" | "category" | "categorySlug" |
  "coverPath" | "coverAlt" | "width" | "height">;

export function ArticleCards({ rows, locale = "id", heading: Heading = "h2", search = "" }:
  { rows: Card[]; locale?: Locale; heading?: "h2" | "h3"; search?: string }) {
  return <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
    {rows.map((row) => {
      const image = articleCover(row);
      return <article key={row.id} lang={row.language} className="flex min-w-0 flex-col gap-3 rounded-card border border-rule bg-card p-3 transition-colors hover:border-accent motion-reduce:transition-none">
        <a className={coverLinkClass + " rounded-lg"} href={"/p/" + row.permalink} aria-label={(locale === "en" ? "Open article: " : "Buka artikel: ") + row.title}>
          {image
            ? <picture className="block overflow-hidden rounded-lg"><img className="aspect-video w-full object-cover"
              src={image.url} alt={image.alt} width={image.width ?? 1200} height={image.height ?? 675} loading="lazy" /></picture>
            : <div aria-hidden="true" className="blog-cover-fallback flex aspect-video items-end overflow-hidden rounded-lg p-4">
              <span className="line-clamp-3 break-words font-display text-xl font-bold leading-tight sm:text-2xl">{row.title}</span>
            </div>}
        </a>
        <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
            {row.publishedAt && <><time dateTime={new Date(row.publishedAt).toISOString()}>{formatDate(row.publishedAt, locale)}</time><span aria-hidden="true">·</span></>}
            <span>{row.readingMinutes} {locale === "en" ? "min read" : "menit baca"}</span>
          </p>
          <Heading className="break-words font-display text-xl font-bold leading-snug">
            <a className="hover:text-accent hover:underline" href={"/p/" + row.permalink}>{search ? <Highlights value={searchHighlights(row.title, search)} /> : row.title}</a>
          </Heading>
          {row.categorySlug && <a className="mt-auto w-fit pt-1 text-sm font-semibold text-accent underline underline-offset-4"
            href={"/category/" + row.categorySlug}>{row.category}</a>}
        </div>
      </article>;
    })}
  </div>;
}
