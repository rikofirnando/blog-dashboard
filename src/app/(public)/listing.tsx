import { publicDocument, publicPage } from "@/server/render/public-document";
import { slug } from "@/lib/article-input";
import { searchHighlights } from "@/lib/search-highlight";
import { featuredArchive, pageNumber, publicSearch } from "@/lib/public-input";
import { articleCover, siteUrl, taxonomies, type BlogFilter } from "@/server/services/public-blog";
import { browsePosts } from "@/server/services/public-blog";
import { cachedBrowse, cachedTaxonomy } from "@/server/services/public-cache";
import { formatDate, Shell, type Locale } from "./shell";
import { ArticleCards, coverLinkClass, Highlights } from "./article-cards";
import { PublicShell } from "./public-shell";

type Query = Record<string, string | string[] | undefined>;
export const listingQuery = (request: Request): Query => Object.fromEntries(new URL(request.url).searchParams);
function missing() {
  return publicDocument(<Shell><h1 className="py-12 text-3xl font-bold">Halaman tidak ditemukan</h1></Shell>,
    { title: "Halaman tidak ditemukan · Blog Dashboard", robots: "noindex" }, 404, "no-store");
}

type ListingInput = { query: Query; section?: string; keyName?: string };
export function Listing(input: ListingInput) {
  return publicPage(() => renderListing(input));
}
async function renderListing({ query, section, keyName }: ListingInput) {
  const page = pageNumber.parse(query.page);
  const locale: Locale = section === "en" || (section === "search" && query.lang === "en") ? "en" : "id";
  const en = locale === "en";
  const archive = section === "articles" || section === "category";
  const featured = section === "articles" && featuredArchive.parse(query.featured) === "true";
  const searchPage = section === "search";
  const cards = archive || searchPage;
  const limit = cards ? 12 : 10;
  const search = section === "search" ? publicSearch.parse(query.q) : "";
  const filter: BlogFilter = { page, limit, ...(archive && { latest: true }), ...(featured && { featured: true }), ...(section === "en" && { language: "en" }),
    ...(section === "search" && search && { search, ...(en && { language: "en" }) }) };
  let title = section === "search" ? en ? "Search articles" : "Cari artikel" : en ? "Articles in English" : featured ? "Unggulan" : "Semua Artikel";
  let pathname = section === "search" ? "/search" : section === "en" ? "/lang/en" : "/articles";
  if (keyName && section) {
    if (!Object.hasOwn(taxonomies, section) || !slug.safeParse(keyName).success) return missing();
    const kind = section as keyof typeof taxonomies;
    const taxonomy = await cachedTaxonomy(kind, keyName);
    if (!taxonomy) return missing();
    title = taxonomy.title;
    pathname = "/" + kind + "/" + keyName;
    filter[kind] = taxonomy.id;
  }
  const { rows, count } = section === "search" ? search ? await browsePosts(filter) : { rows: [], count: 0 } : await cachedBrowse(filter);
  const pageUrl = (number: number) => {
    const params = new URLSearchParams({
      ...(search && { q: search }), ...(section === "search" && en && { lang: "en" }),
      ...(featured && { featured: "true" }), ...(number > 1 && { page: String(number) }),
    });
    return params.size ? pathname + "?" + params : pathname;
  };
  const pages = Math.ceil(count / limit);
  if (archive && page > 1 && page > pages) return missing();
  return publicDocument(await PublicShell({ locale, adPage: searchPage ? "other" : "archive", children: <>
    <div className="flex flex-wrap items-end justify-between gap-6 py-9">
      <h1 className="font-display text-4xl font-bold tracking-tight">{title}</h1>
      <form action="/search" className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-semibold">{en ? "Search articles" : "Cari artikel"}
          <input name="q" type="search" maxLength={100} defaultValue={search} required
            className="mt-1 block rounded-lg border border-rule bg-card p-2" /></label>
        {en && <input name="lang" type="hidden" value="en" />}
        <button className="rounded-lg bg-accent px-4 py-2 font-semibold text-[var(--color-on-accent)]">{en ? "Search" : "Cari"}</button>
      </form>
    </div>
    {!rows.length && <p className="py-6 text-muted">{section === "search" && !search
      ? en ? "Enter a search term." : "Masukkan kata kunci."
      : en ? "No articles found." : "Artikel tidak ditemukan."}</p>}
    {cards ? <ArticleCards rows={rows} locale={locale} search={search} /> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((row) => {
        const image = articleCover(row);
        return <article key={row.id} lang={row.language} className="overflow-hidden rounded-card border border-rule bg-card">
          {image && <a className={coverLinkClass} href={"/p/" + row.permalink} aria-label={(en ? "Open article: " : "Buka artikel: ") + row.title}><picture><img className="aspect-video w-full object-cover" src={image.url} alt={image.alt}
            width={image.width ?? 1200} height={image.height ?? 630} loading="lazy" /></picture></a>}
          <div className="space-y-3 p-5">
            {row.featured && <p className="text-sm font-semibold text-accent">{en ? "Featured" : "Unggulan"}</p>}
            <h2 className="font-display text-xl font-bold"><a className="hover:underline" href={"/p/" + row.permalink}>{search ? <Highlights value={searchHighlights(row.title, search)} /> : row.title}</a></h2>
            <p className="text-sm text-muted"><Highlights value={row.highlighted?.includes("⟦") ? row.highlighted : searchHighlights(row.excerpt || row.highlighted || "", search)} /></p>
            <div className="flex flex-wrap gap-x-3 gap-y-2 text-sm text-accent">
              {row.categorySlug && <a className="underline" href={"/category/" + row.categorySlug}>{row.category}</a>}
              {row.tagLinks.map((tag) => <a key={tag.slug} className="underline" href={"/tag/" + tag.slug}>{tag.name}</a>)}
            </div>
            <p className="text-sm text-muted">{formatDate(row.publishedAt, locale)} · {row.readingMinutes} {en ? "min read" : "menit baca"}</p>
          </div>
        </article>;
      })}
    </div>}
    {cards ? pages > 1 && page <= pages && <ArchivePagination page={page} pages={pages} pageUrl={pageUrl} locale={locale} /> : count > limit && <nav className="mt-8 flex items-center gap-4" aria-label={en ? "Pagination" : "Halaman hasil"}>
      {page > 1 && <a className="text-accent underline" href={pageUrl(page - 1)}>{en ? "Previous" : "Sebelumnya"}</a>}
      <span aria-current="page">{page} / {pages}</span>
      {page < pages && <a className="text-accent underline" href={pageUrl(page + 1)}>{en ? "Next" : "Berikutnya"}</a>}
    </nav>}
  </> }), { title, language: locale, canonical: siteUrl(pageUrl(page)),
    robots: section === "search" ? "noindex, follow" : undefined,
  }, 200, section === "search" || query.page !== undefined || featured ? "no-store" : undefined);
}

function ArchivePagination({ page, pages, pageUrl, locale }: { page: number; pages: number; pageUrl: (page: number) => string; locale: Locale }) {
  const en = locale === "en";
  const numbers = pages <= 7 ? Array.from({ length: pages }, (_, index) => index + 1)
    : page <= 3 ? [1, 2, 3, 4, pages]
    : page >= pages - 2 ? [1, pages - 3, pages - 2, pages - 1, pages]
    : [1, page - 1, page, page + 1, pages];
  const linkClass = "inline-grid min-h-9 min-w-9 place-items-center rounded-md border border-rule bg-card px-2 font-medium text-ink hover:bg-[var(--color-hover)]";
  return <nav className="mt-8 flex flex-wrap items-center justify-center gap-1.5 text-sm" aria-label={en ? "Pagination" : "Halaman artikel"}>
    {page > 1 && <a className={linkClass} href={pageUrl(page - 1)} rel="prev" aria-label={en ? "Previous page" : "Halaman sebelumnya"}>‹</a>}
    {numbers.map((number, index) => <span key={number} className="inline-flex items-center gap-1.5">
      {index > 0 && number - numbers[index - 1] > 1 && <span className="px-1 text-muted" aria-hidden="true">…</span>}
      <a href={pageUrl(number)} aria-label={(en ? "Page " : "Halaman ") + number} aria-current={number === page ? "page" : undefined}
        className={number === page
          ? "inline-grid min-h-9 min-w-9 place-items-center rounded-md bg-accent px-2 font-semibold text-[var(--color-on-accent)]" : linkClass}>{number}</a>
    </span>)}
    {page < pages && <a className={linkClass} href={pageUrl(page + 1)} rel="next" aria-label={en ? "Next page" : "Halaman berikutnya"}>›</a>}
  </nav>;
}
