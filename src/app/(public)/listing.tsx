import { Icon } from "@/components/ui/icon";
import { publicDocument, publicNotFound, publicPage } from "@/server/render/public-document";
import { slug } from "@/lib/article-input";
import { featuredArchive, pageNumber, publicSearch } from "@/lib/public-input";
import { collectionIsIndexable, metadataText, siteUrl } from "@/lib/public-seo";
import { browsePosts, taxonomies, type BlogFilter } from "@/server/services/public-blog";
import { cachedBlogCategories, cachedBrowse, cachedPublicViewAvailability, cachedTaxonomy } from "@/server/services/public-cache";
import type { Locale } from "./shell";
import { ArticleCards } from "./article-cards";
import { EmptyState, PageBanner, SearchBar } from "./public-ui";
import { PublicShell } from "./public-shell";

type Query = Record<string, string | string[] | undefined>;
export const listingQuery = (request: Request): Query => Object.fromEntries(new URL(request.url).searchParams);

type ListingInput = { query: Query; section?: string; keyName?: string };
export function Listing(input: ListingInput) {
  return publicPage(() => renderListing(input));
}

async function renderListing({ query, section, keyName }: ListingInput) {
  const page = pageNumber.parse(query.page);
  const locale: Locale = section === "en" || query.lang === "en" ? "en" : "id";
  const en = locale === "en";
  const archive = section === "articles" || section === "category";
  const featured = section === "articles" && featuredArchive.parse(query.featured) === "true";
  const searchPage = section === "search";
  const limit = archive || searchPage ? 12 : 10;
  const search = archive || searchPage ? publicSearch.parse(query.q) : "";
  const [categories, hasViews, taxonomy] = await Promise.all([
    cachedBlogCategories().catch(() => []),
    archive ? cachedPublicViewAvailability().catch(() => false) : false,
    keyName && section && Object.hasOwn(taxonomies, section) && slug.safeParse(keyName).success
      ? cachedTaxonomy(section as keyof typeof taxonomies, keyName) : null,
  ]);
  if (keyName && !taxonomy) return publicNotFound(locale);

  const sort = archive && (query.sort === "latest" || query.sort === "reading" || (query.sort === "popular" && hasViews))
    ? query.sort : undefined;
  const filter: BlogFilter = { page, limit, metrics: archive || searchPage,
    ...(archive && { latest: true }), ...(featured && { featured: true }), ...(sort && { sort }),
    ...(section === "en" && { language: "en" }), ...(search && { search }),
    ...(searchPage && search && en && { language: "en" }),
  };
  if (taxonomy) filter[section as keyof typeof taxonomies] = taxonomy.id;

  const title = taxonomy?.title ?? (searchPage ? en ? "Search articles" : "Cari artikel"
    : section === "category" ? en ? "Categories" : "Kategori"
    : section === "en" ? "Articles in English" : featured ? en ? "Featured articles" : "Artikel Unggulan" : en ? "All articles" : "Semua Artikel");
  const pathname = taxonomy ? "/" + section + "/" + keyName : searchPage ? "/search" : section === "en" ? "/lang/en" : section === "category" ? "/category" : "/articles";
  const { rows, count } = searchPage ? search ? await browsePosts(filter) : { rows: [], count: 0 }
    : search ? await browsePosts(filter) : await cachedBrowse(filter);
  const pages = Math.ceil(count / limit);
  if (page > 1 && page > pages) return publicNotFound(locale);

  const common: Record<string, string> = en && section !== "en" ? { lang: "en" } : {};
  const scope: Record<string, string> = { ...common, ...(featured && { featured: "true" }) };
  const criteria = { ...scope, ...(search && { q: search }), ...(sort && { sort }) };
  const href = (path: string, params: Record<string, string>) => {
    const encoded = new URLSearchParams(params);
    return encoded.size ? path + "?" + encoded : path;
  };
  const pageUrl = (number: number) => href(pathname, { ...criteria, ...(number > 1 && { page: String(number) }) });
  const number = new Intl.NumberFormat(en ? "en-GB" : "id-ID").format(count);
  const pageTitle = [title, search, page > 1 ? (en ? "Page " : "Halaman ") + page : undefined].filter(Boolean).join(" · ");
  const taxonomyDescription = metadataText(taxonomy?.description);
  const description = [taxonomyDescription ?? pageTitle, taxonomyDescription && page > 1 ? (en ? "Page " : "Halaman ") + page : undefined]
    .filter(Boolean).join(" · ");
  const noindex = searchPage || !!search || featured || (!!sort && sort !== "latest") || pathname === "/category"
    || ((taxonomy || section === "en") && !collectionIsIndexable(section, count));
  const canonical = siteUrl(sort === "latest" && !search
    ? href(pathname, { ...scope, ...(page > 1 && { page: String(page) }) }) : pageUrl(page));

  return publicDocument(await PublicShell({ locale, currentPath: pathname, categories, adPage: searchPage ? "other" : "archive", children: <>
    <PageBanner title={title} icon={section === "category" ? "folder" : searchPage ? "search" : "articles"}
      description={taxonomy ? en ? "Browse the articles in this collection." : "Jelajahi artikel dalam koleksi ini."
        : en ? "Browse practical guides and notes, or find a specific topic." : "Jelajahi panduan praktis dan catatan teknis, atau cari topik tertentu."}
      badge={searchPage && !search ? undefined : number + (en ? count === 1 ? " article" : " articles" : " artikel")} />
    <div className="public-list-toolbar" data-testid="archive-articles-toolbar">
      <SearchBar locale={locale} value={search} testId="archive-articles-search" action={archive ? pathname : "/search"} params={{ ...(archive ? scope : common), ...(sort && { sort }) }} />
      {archive && <form action={pathname} className="public-sort">
        {Object.entries({ ...scope, ...(search && { q: search }) }).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <label className="sr-only" htmlFor="article-sort">{en ? "Sort articles" : "Urutkan artikel"}</label>
        <Icon name="sort" />
        <select id="article-sort" name="sort" data-testid="archive-articles-sort" defaultValue={sort ?? (search ? "" : "latest")} data-public-sort>
          {search && <option value="">{en ? "Relevance" : "Relevansi"}</option>}
          <option value="latest">{en ? "Latest" : "Terbaru"}</option>
          {hasViews && <option value="popular">{en ? "Most popular" : "Terpopuler"}</option>}
          <option value="reading">{en ? "Reading time" : "Waktu Baca"}</option>
        </select>
        <noscript><button type="submit" className="public-button public-secondary">{en ? "Apply" : "Terapkan"}</button></noscript>
      </form>}
      {archive && categories.length > 0 && <nav className="public-category-filters" aria-label={en ? "Filter by category" : "Filter menurut kategori"}>
        <a className="public-pill" aria-current={(section === "articles" && !featured) || pathname === "/category" ? "page" : undefined}
          href={href("/articles", { ...common, ...(search && { q: search }), ...(sort && { sort }) })}><Icon name="folder" small />{en ? "All categories" : "Semua Kategori"}</a>
        {categories.map(({ slug, name }) => <a key={slug} className="public-pill" aria-current={section === "category" && keyName === slug ? "page" : undefined}
          href={href("/category/" + slug, { ...common, ...(search && { q: search }), ...(sort && { sort }) })}>{name}</a>)}
      </nav>}
    </div>
    {rows.length ? <ArticleCards rows={rows} locale={locale} search={search} showTags={!archive && !searchPage} />
      : <EmptyState title={searchPage && !search ? en ? "Enter a search term" : "Masukkan kata kunci"
        : en ? "No articles found" : "Artikel tidak ditemukan"}
        description={search ? en ? "Try a shorter keyword or another category." : "Coba kata kunci yang lebih singkat atau kategori lain."
          : archive ? en ? "Explore another category or browse the full archive." : "Jelajahi kategori lain atau buka arsip lengkap." : undefined}
        reset={search || taxonomy ? { href: href(taxonomy && search ? pathname : "/articles", scope),
          label: taxonomy && search ? en ? "Clear search" : "Hapus pencarian" : en ? "Browse all articles" : "Jelajahi Semua Artikel" } : undefined} />}
    {pages > 1 && page <= pages && <ArchivePagination page={page} pages={pages} pageUrl={pageUrl} locale={locale} />}
  </> }), { title: pageTitle, language: locale, canonical, description,
    robots: noindex ? "noindex, follow" : undefined,
  }, 200, searchPage || search || sort || query.page !== undefined || featured ? "no-store" : undefined);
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
