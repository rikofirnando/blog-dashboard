import { stripEmDash } from "@/lib/display-text";
/* eslint-disable @next/next/no-img-element -- This route renders standalone HTML. */
import { Icon } from "@/components/ui/icon";
import { profilePhoto, userId } from "@/lib/auth-input";
import { cardImageSizes } from "@/lib/media-path";
import { siteUrl } from "@/lib/public-seo";
import { authorSearchScope, pageNumber, publicLanguage, publicSearch } from "@/lib/public-input";
import { articleCover, publicAuthor } from "@/server/services/public-blog";
import { publicDocument, publicNotFound, publicPage, publicSearchLimit } from "@/server/render/public-document";
import { formatDate } from "../../shell";
import { coverLinkClass } from "../../article-cards";
import { PublicShell } from "../../public-shell";

type Props = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Props) {
  return publicPage(async () => {
    const id = userId.safeParse((await params).id);
    const query = new URL(request.url).searchParams;
    const locale = publicLanguage.catch("id").parse(query.get("lang"));
    const en = locale === "en";
    const search = publicSearch.parse(query.get("q"));
    const scope = authorSearchScope.parse(query.get("scope"));
    if (!id.success) return publicNotFound(locale);
    if (search) {
      const blocked = await publicSearchLimit(request, locale);
      if (blocked) return blocked;
    }
    const requestedPage = pageNumber.parse(query.get("page"));
    const profile = await publicAuthor(id.data, requestedPage, search, scope);
    if (!profile || requestedPage !== profile.page) return publicNotFound(locale);

    const { author, articles, page, pageCount } = profile;
    const avatar = profilePhoto.safeParse(author.avatarUrl).data;
    const initials = author.name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
    const href = (number: number) => {
      const params = new URLSearchParams({ ...(en && { lang: "en" }), ...(search && { q: search }),
        ...(scope === "all" && { scope }), ...(number > 1 && { page: String(number) }) });
      return "/author/" + id.data + (params.size ? "?" + params : "");
    };
    const title = (en ? "Author " : "Penulis ") + author.name + (page > 1 ? (en ? " · Page " : " · Halaman ") + page : "");
    const shown = pageCount <= 7 ? Array.from({ length: pageCount }, (_, index) => index + 1)
      : [...new Set([1, page - 1, page, page + 1, pageCount].filter((number) => number >= 1 && number <= pageCount))];
    const paginationControl = "inline-grid min-h-10 min-w-10 place-items-center rounded-md border border-rule bg-card text-accent hover:bg-[var(--color-hover)]";
    const date = (publishedAt: NonNullable<(typeof articles)[number]["publishedAt"]>) =>
      <time dateTime={publishedAt.toISOString()}>{formatDate(publishedAt, locale)}</time>;

    return publicDocument(await PublicShell({ locale, adPage: "archive", children: <>
      <div className="space-y-8 py-8 sm:py-10">
        <header className="flex items-start gap-4 rounded-card border border-rule bg-card p-5 sm:gap-6 sm:p-6">
          <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-rule bg-paper text-xl font-bold text-accent sm:size-24 sm:text-3xl" aria-hidden="true">
            {initials}
            {avatar && <img className="absolute inset-0 size-full object-cover" src={avatar} alt="" width={96} height={96} referrerPolicy="no-referrer" />}
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{en ? "Author" : "Penulis"}</p>
            <h1 className="break-words font-display text-3xl font-bold sm:text-4xl">{author.name}</h1>
            {author.bio && <p className="max-w-prose whitespace-pre-wrap break-words text-muted">{author.bio}</p>}
            {author.linkedin && <a className="inline-flex items-center gap-1 font-semibold text-accent underline" href={author.linkedin}
              target="_blank" rel="noopener noreferrer">LinkedIn</a>}
          </div>
        </header>
        <section className="space-y-5" aria-labelledby="author-posts">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="author-posts" className="min-w-0 break-words font-display text-xl font-bold sm:text-2xl">
              {en ? "More tutorials by " : "Tutorial lain dari "}{author.name}
            </h2>
            <form method="get" role="search" aria-label={en ? "Search articles" : "Cari artikel"}
              className="flex w-full min-w-0 max-w-md items-stretch rounded-lg border border-rule bg-card focus-within:border-accent md:w-auto">
              {en && <input name="lang" type="hidden" value="en" />}
              <input name="q" type="search" aria-label={en ? "Search term" : "Kata kunci pencarian"} maxLength={100}
                defaultValue={search} placeholder={en ? "Search articles…" : "Cari artikel…"}
                className="min-w-0 flex-1 rounded-s-lg bg-transparent px-3 py-2 text-sm text-ink placeholder:text-muted md:w-40" />
              <select data-single-select data-select-size="sm" data-select-class="author-scope-trigger" name="scope" aria-label={en ? "Search scope" : "Cakupan pencarian"} defaultValue={scope}
                className="author-search-scope min-w-0 max-w-[45%] shrink-0 border-s border-rule bg-card px-1 text-sm text-ink sm:px-2">
                <option value="author">{en ? "This author" : "Penulis Ini"}</option>
                <option value="all">{en ? "All authors" : "Semua Penulis"}</option>
              </select>
              <button type="submit" aria-label={en ? "Search" : "Cari"} className="m-0.5 grid min-h-9 min-w-10 shrink-0 place-items-center rounded-md bg-accent text-[var(--color-on-accent)]">
                <Icon name="search" />
              </button>
            </form>
          </div>
          {!articles.length && <p className="text-muted">{en ? "No articles found." : "Artikel tidak ditemukan."}</p>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => {
              const image = articleCover(article);
              return <article key={article.id} lang={article.language} className="min-w-0 overflow-hidden rounded-card border border-rule bg-card">
                <a className={coverLinkClass + " relative aspect-video bg-paper"} href={"/p/" + article.permalink} aria-label={(en ? "Open article: " : "Buka artikel: ") + stripEmDash(article.title)}>
                  {image && <img className="size-full object-cover" src={image.url} alt={image.alt}
                    srcSet={image.srcSet} sizes={image.srcSet ? cardImageSizes : undefined} decoding="async"
                    width={image.width ?? 1200} height={image.height ?? 630} loading="lazy" />}
                  {article.category && <span className="absolute start-3 top-3 rounded-full border border-rule bg-card px-2.5 py-1 text-xs font-semibold text-accent">
                    {article.category}
                  </span>}
                </a>
                <div className="space-y-2.5 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    {article.categorySlug && <a className="font-semibold text-accent hover:underline" href={"/category/" + article.categorySlug}>{article.category}</a>}
                    {article.publishedAt && date(article.publishedAt)}
                  </div>
                  <h3 className="break-words font-display text-xl font-bold">
                    <a className="hover:underline" href={"/p/" + article.permalink}>{stripEmDash(article.title)}</a>
                  </h3>
                  <p className="flex flex-wrap gap-x-2 text-sm text-muted">
                    <span>{article.readingMinutes} {en ? "min read" : "menit baca"}</span>
                    {article.publishedAt && <><span aria-hidden="true">·</span>{date(article.publishedAt)}</>}
                  </p>
                  {article.excerpt && <p className="line-clamp-3 break-words text-sm text-muted">{stripEmDash(article.excerpt)}</p>}
                  {article.author && <p className="text-sm text-muted">{en ? "By" : "Oleh"} <a className="font-semibold text-accent hover:underline"
                    href={"/author/" + article.authorId + (en ? "?lang=en" : "")}>{article.author}</a></p>}
                </div>
              </article>;
            })}
          </div>
          {pageCount > 1 && <nav className="flex flex-wrap items-center justify-center gap-2" aria-label={en ? "Pagination" : "Halaman artikel"}>
            {page > 1 ? <a className={paginationControl} href={href(page - 1)} aria-label={en ? "Previous page" : "Halaman sebelumnya"}><Icon name="previous" /></a>
              : <span className={paginationControl + " opacity-50"} aria-hidden="true"><Icon name="previous" /></span>}
            {shown.map((number, index) => <span key={number} className="contents">
              {index > 0 && number > shown[index - 1] + 1 && <span className="px-1 text-muted" aria-hidden="true">…</span>}
              {number === page ? <span className="inline-grid min-h-10 min-w-10 place-items-center rounded-md bg-accent font-semibold text-[var(--color-on-accent)]"
                aria-current="page">{number}</span> : <a href={href(number)} className={paginationControl}>{number}</a>}
            </span>)}
            {page < pageCount ? <a className={paginationControl} href={href(page + 1)} aria-label={en ? "Next page" : "Halaman berikutnya"}><Icon name="next" /></a>
              : <span className={paginationControl + " opacity-50"} aria-hidden="true"><Icon name="next" /></span>}
          </nav>}
        </section>
      </div>
    </> }), { title, language: locale, description: author.bio, avatarUrl: avatar, canonical: siteUrl(href(page)),
      robots: search || scope === "all" ? "noindex, follow" : undefined }, 200, "no-cache");
  });
}
