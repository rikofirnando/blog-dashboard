/* eslint-disable @next/next/no-img-element -- Document responses use fixed-size native images. */
import { stripEmDash } from "@/lib/display-text";
import { Icon } from "@/components/ui/icon";
import { articleCover, type browsePosts } from "@/server/services/public-blog";
import { formatDate, type Locale } from "./shell";
import { searchHighlights } from "@/lib/search-highlight";
import { cardImageSizes } from "@/lib/media-path";

export const coverLinkClass = "block cursor-pointer transition-opacity hover:opacity-85 focus-visible:outline-focus motion-reduce:transition-none";

export function Highlights({ value }: { value: string }) {
  return <>{value.split(/(⟦[^⟧]+⟧)/u).map((word, index) => word.startsWith("⟦") && word.endsWith("⟧")
    ? <mark key={index} className="rounded-sm bg-[var(--color-mark-yellow)] px-0.5 text-ink">{word.slice(1, -1)}</mark> : word)}</>;
}

type Row = Awaited<ReturnType<typeof browsePosts>>["rows"][number];
type Card = Pick<Row, "id" | "title" | "permalink" | "language" | "publishedAt" | "readingMinutes" |
  "category" | "categorySlug" | "coverPath" | "coverAlt" | "width" | "height"> &
  Partial<Pick<Row, "excerpt" | "highlighted" | "featured" | "views" | "reactions" | "tagLinks" | "coverMediaAlt" | "variants">>;

const motifs = [
  [/linux|server|\bos\b/i, "M3 5h18v14H3z M6 9l3 3-3 3m6 0h5"],
  [/network|cloud|routing|jaringan/i, "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20 M2 12h20 M12 2q-9 10 0 20 9-10 0-20"],
  [/qa|test|automation/i, "M12 2l9 4v5q0 7-9 11-9-4-9-11V6z M8 12l3 3 5-6"],
  [/security|keamanan/i, "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3"],
  [/\bai\b|data|llm/i, "M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9z M18 2v6m-3-3h6"],
  [/software|web|dev/i, "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"],
  [/app|tutorial|guide|panduan/i, "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5"],
] as const;

export function ArticleCards({ rows, locale = "id", heading: Heading = "h2", search = "", showTags = false }: {
  rows: Card[]; locale?: Locale; heading?: "h2" | "h3"; search?: string; showTags?: boolean;
}) {
  const en = locale === "en";
  const numbers = new Intl.NumberFormat(en ? "en-GB" : "id-ID");
  return <div className="public-card-grid">
    {rows.map((row) => {
      const image = articleCover(row);
      const href = "/p/" + row.permalink;
      const reading = row.readingMinutes + (en ? " min read" : " menit baca");
      const excerpt = row.highlighted?.includes("⟦") ? row.highlighted : searchHighlights(row.excerpt || "", search);
      return <article key={row.id} lang={row.language} className="public-post-card">
        <a className="public-card-cover" href={href} aria-label={(en ? "Open article: " : "Buka artikel: ") + stripEmDash(row.title)}>
          {image ? <img src={image.url} alt={image.alt} width={image.width ?? 1200} height={image.height ?? 675}
            srcSet={image.srcSet} sizes={image.srcSet ? cardImageSizes : undefined} loading="lazy" decoding="async" />
            : <div className="public-cover-pattern public-motif" data-cover={row.categorySlug ? "category" : "general"} aria-hidden="true"><svg viewBox="0 0 24 24" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d={motifs.find(([pattern]) => pattern.test(row.categorySlug + " " + row.category))?.[1] ?? "M5 2h9l5 5v15H5z M14 2v6h5M9 12h6M9 16h4"} />
            </svg></div>}
          {row.readingMinutes > 0 && <span className="public-cover-time"><Icon name="clock" small />{reading}</span>}
        </a>
        <div className="public-post-content">
          {(row.categorySlug || row.featured) && <div className="flex flex-wrap gap-1.5">
            {row.categorySlug && <a className="public-pill" href={"/category/" + row.categorySlug + (en ? "?lang=en" : "")}>{row.category}</a>}
            {row.featured && <span className="public-pill"><Icon name="star" small />{en ? "Featured" : "Unggulan"}</span>}
          </div>}
          <Heading><a href={href}>{search ? <Highlights value={searchHighlights(stripEmDash(row.title), search)} /> : stripEmDash(row.title)}</a></Heading>
          {excerpt && <p className="public-post-excerpt line-clamp-2 break-words text-sm leading-relaxed text-muted"><Highlights value={stripEmDash(excerpt)} /></p>}
          {showTags && row.tagLinks?.length ? <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-accent">
            {row.tagLinks.map((tag) => <a key={tag.slug} className="hover:underline" href={"/tag/" + tag.slug}>{tag.name}</a>)}
          </div> : null}
          <div className="public-post-footer">
            <div className="public-post-metadata">
              {row.publishedAt && <time dateTime={new Date(row.publishedAt).toISOString()}>{formatDate(row.publishedAt, locale)}</time>}
              {row.reactions != null && <span className="inline-flex items-center gap-1" title={en ? "Reactions" : "Reaksi"}>
                <Icon name="heart" small /><span className="sr-only">{en ? "Reactions" : "Reaksi"} </span>{numbers.format(row.reactions)}</span>}
              {row.views != null && <span className="inline-flex items-center gap-1" title={en ? "Views" : "Tayangan"}>
                <Icon name="preview" small /><span className="sr-only">{en ? "Views" : "Tayangan"} </span>{numbers.format(row.views)}</span>}
            </div>
            <a className="public-arrow-link" href={href} aria-label={(en ? "Read: " : "Baca: ") + stripEmDash(row.title)}>{en ? "Read" : "Baca"}<span className="spotlight-word">{en ? " article" : " artikel"}</span> <Icon name="arrow" small /></a>
          </div>
        </div>
      </article>;
    })}
  </div>;
}
