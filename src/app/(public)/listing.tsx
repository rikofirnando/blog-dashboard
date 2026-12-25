import { Icon } from "@/components/ui/icon";
import { publicDocument, publicNotFound, publicPage, publicSearchLimit } from "@/server/render/public-document";
import { slug } from "@/lib/article-input";
import { featuredArchive, pageNumber, publicSearch } from "@/lib/public-input";
import { collectionIsIndexable, metadataText, siteUrl } from "@/lib/public-seo";
import { browsePosts, taxonomies, type BlogFilter } from "@/server/services/public-blog";
import { cachedPostCount, cachedTags, cachedCategoryPreviews, cachedBlogCategories, cachedBrowse, cachedPublicViewAvailability, cachedTaxonomy } from "@/server/services/public-cache";
import type { Locale } from "./shell";
import { ArticleCards } from "./article-cards";
import { EmptyState, PageBanner, SearchBar } from "./public-ui";
import { PublicShell } from "./public-shell";

type Query = Record<string, string | string[] | undefined>;
export const listingQuery = (request: Request): Query => Object.fromEntries(new URL(request.url).searchParams);

type ListingInput = { query: Query; section?: string; keyName?: string };
export function Listing(input: ListingInput, request: Request) {
  return publicPage(() => renderListing(input, request));
}

async function renderListing({ query, section, keyName }: ListingInput, request: Request) {
  const page = pageNumber.parse(query.page);
  const locale: Locale = section === "en" || query.lang === "en" ? "en" : "id";
  const en = locale === "en";
  const directory = section === "category" && !keyName && !query.q && !query.sort && !query.page;
  const archive = section === "articles" || (!directory && section === "category") || section === "tag";
  const category = section === "category" ? keyName : archive ? slug.safeParse(query.category).data : undefined;
  const tag = section === "tag" ? keyName : archive ? slug.safeParse(query.tag).data : undefined;
  const featured = section === "articles" && featuredArchive.parse(query.featured) === "true";
  const searchPage = section === "search";
  const limit = archive || searchPage ? 12 : 10;
  const search = archive || searchPage ? publicSearch.parse(query.q) : "";
  if (search) {
    const blocked = await publicSearchLimit(request, locale);
    if (blocked) return blocked;
  }
  const [categories, hasViews, taxonomy, tags, previews, total] = await Promise.all([
    cachedBlogCategories().catch(() => []),
    archive ? cachedPublicViewAvailability().catch(() => false) : false,
    keyName && section && Object.hasOwn(taxonomies, section) && slug.safeParse(keyName).success
      ? cachedTaxonomy(section as keyof typeof taxonomies, keyName) : null,
    archive ? cachedTags() : [],
    directory ? cachedCategoryPreviews() : [], cachedPostCount(),

  ]);
  if (keyName && !taxonomy) return publicNotFound(locale);

  const sort = archive && (query.sort === "latest" || query.sort === "reading" || (query.sort === "popular" && hasViews))
    ? query.sort : undefined;
  const filter: BlogFilter = { page, limit, metrics: archive || searchPage,
    ...(archive && { latest: true }), ...(featured && { featured: true }), ...(sort && { sort }),
    ...(section === "en" && { language: "en" }), ...(search && { search }),
    ...(searchPage && search && en && { language: "en" }),
  };
  const selectedCategory = categories.find(item => item.slug === category);
  const selectedTag = tags.find(item => item.slug === tag);
  const [group, topic] = await Promise.all([
    selectedCategory && section !== "category" ? cachedTaxonomy("category", selectedCategory.slug) : null,
    selectedTag && section !== "tag" ? cachedTaxonomy("tag", selectedTag.slug) : null,
  ]);
  if (group) filter.category = group.id;
  if (topic) filter.tag = topic.id;
  if (taxonomy) filter[section as keyof typeof taxonomies] = taxonomy.id;

  const title = taxonomy?.title ?? (searchPage ? en ? "Search articles" : "Cari artikel"
    : section === "category" ? en ? "Categories" : "Kategori"
    : section === "en" ? "Articles in English" : featured ? en ? "Featured articles" : "Artikel Unggulan" : en ? "All articles" : "Semua Artikel");
  const pathname = taxonomy ? "/" + section + "/" + keyName : searchPage ? "/search" : section === "en" ? "/lang/en" : section === "category" ? "/category" : "/articles";

  const { rows, count } = directory ? { rows: previews, count: total } : search ? await browsePosts(filter)
    : searchPage ? { rows: [], count: 0 } : await cachedBrowse(filter);
  const grouped = directory ? Map.groupBy(previews, row => row.categorySlug) : undefined;
  const pages = directory ? 1 : Math.ceil(count / limit);
  if (page > 1 && page > pages) return publicNotFound(locale);

  const common: Record<string, string> = en && section !== "en" ? { lang: "en" } : {};
  const scope: Record<string, string> = { ...common, ...(group && { category: category! }), ...(topic && { tag: tag! }), ...(featured && { featured: "true" }) };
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
  const noindex = !!group || !!topic || searchPage || !!search || featured || (!!sort && sort !== "latest") || pathname === "/category"
    || ((taxonomy || section === "en") && !collectionIsIndexable(section, count));
  const canonical = siteUrl(sort === "latest" && !search
    ? href(pathname, { ...scope, ...(page > 1 && { page: String(page) }) }) : pageUrl(page));

  return publicDocument(await PublicShell({ locale, currentPath: pathname, total, categories, adPage: searchPage ? "other" : "archive", children: <>
    <PageBanner eyebrow={directory ? en ? "Directory" : "Direktori" : searchPage ? en ? "Search" : "Pencarian" : en ? "Archive" : "Arsip"} title={title} icon={section === "category" ? "folder" : searchPage ? "search" : "articles"}
      description={directory ? en ? "Jump to a category or search all articles." : "Pilih kategori atau cari di semua artikel." : taxonomy ? en ? "Browse the articles in this collection." : "Jelajahi artikel dalam koleksi ini."
        : en ? "Browse practical guides and notes, or find a specific topic." : "Jelajahi panduan praktis dan catatan teknis, atau cari topik tertentu."}
      badge={searchPage && !search ? undefined : (directory ? categories.length + (en ? " categories · " : " kategori · ") : "") + number + (en ? count === 1 ? " article" : " articles" : " artikel")} />
    {directory && categories.length ? <>
      <div className="public-list-toolbar" data-testid="archive-articles-toolbar">
        <SearchBar locale={locale} testId="archive-articles-search" action="/articles" params={common} />
      </div>
      <nav className="public-jumps" aria-label={title} data-testid="directory-category-links">
        {categories.map(item => <a className="public-pill" key={item.slug} href={"#kategori-" + item.slug}>{item.name} <b>{item.count}</b></a>)}
      </nav>
      {categories.map(item => {
        const url = href("/category/" + item.slug, common);
        return <section className="public-group" id={"kategori-" + item.slug} key={item.slug}>
          <div className="public-section-header">
            <h2><a href={url}>{item.name} <Icon name="next" small /></a></h2>
            <span className="public-count">{item.count} {en ? item.count === 1 ? "article" : "articles" : "artikel"}</span>
            <a className="public-arrow-link" href={url}>{en ? "View all" : "Lihat semua"} <Icon name="arrow" small /></a>
          </div>
          <ArticleCards rows={grouped?.get(item.slug) ?? []} locale={locale} heading="h3" />
        </section>;
      })}
    </> : <div className={archive ? "public-archive" : undefined}>
    {archive && <aside className="public-filters" data-testid="archive-filters-panel">
      <details className="filter-toggle">
        <summary data-testid="archive-filters-toggle">{en ? "Filter by category & topic" : "Filter: Kategori & Topik"} <b>{Number(!!category) + Number(!!tag)}</b><Icon name="chevron" small /></summary>
      </details>
      {(["category", "tag"] as const).map(kind => {
        const isGroup = kind === "category";
        const active = isGroup ? category : tag;
        const all = en ? "All" : "Semua";
        return <details key={kind} open={isGroup} className="filter-block">
          <summary data-testid={isGroup ? "archive-category-toggle" : "archive-topic-toggle"}>
            {isGroup ? en ? "Categories" : "Kategori" : en ? "Topics" : "Topik"}
            {!isGroup && <span>{selectedTag?.name ?? all}</span>}<Icon name="chevron" small />
          </summary>
          <div><div className="filter-options">
            {[{ name: all, count: total, slug: "" }, ...(isGroup ? categories : tags)].map(item => {
              const params: Record<string,string> = { ...criteria, ...(category && { category }), ...(tag && { tag }) };
              if (item.slug) params[kind] = item.slug;
              else delete params[kind];
              return <a key={item.slug} href={href("/articles", params)} aria-current={(active ?? "") === item.slug ? "true" : undefined}>
                {item.name}<b>{item.count}</b>
              </a>;
            })}
          </div></div>
        </details>;
      })}
    </aside>}
    <div className="min-w-0">
    <div className="public-list-toolbar" data-testid="archive-articles-toolbar">
      <SearchBar locale={locale} value={search} testId="archive-articles-search" action={archive ? pathname : "/search"} params={{ ...(archive ? scope : common), ...(sort && { sort }) }} />
      {archive && <form action={pathname} className="public-sort">
        {Object.entries({ ...scope, ...(search && { q: search }) }).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <label className="sr-only" htmlFor="article-sort">{en ? "Sort articles" : "Urutkan artikel"}</label>
        <Icon name="sort" />
        <select data-single-select id="article-sort" name="sort" data-testid="archive-articles-sort" defaultValue={sort ?? (search ? "" : "latest")} data-public-sort>
          {search && <option value="">{en ? "Relevance" : "Relevansi"}</option>}
          <option value="latest">{en ? "Latest" : "Terbaru"}</option>
          {hasViews && <option value="popular">{en ? "Most popular" : "Terpopuler"}</option>}
          <option value="reading">{en ? "Reading time" : "Waktu Baca"}</option>
        </select>
        <noscript><button type="submit" className="public-button public-secondary">{en ? "Apply" : "Terapkan"}</button></noscript>
      </form>}
    </div>
    {archive && (category || tag || search || featured) && <div className="public-jumps">
      {[selectedCategory?.name ?? category, selectedTag?.name ?? tag, search, featured && title].map((text, i) =>
        text && <span key={i} className="public-pill">{text}</span>)}
      <a className="public-arrow-link" data-testid="archive-reset-link" href={href("/articles", common)}>{en ? "Reset filters" : "Reset filter"} ×</a>
    </div>}
    {rows.length ? <ArticleCards rows={rows} locale={locale} search={search} showTags={!archive && !searchPage} />
      : <EmptyState title={searchPage && !search ? en ? "Enter a search term" : "Masukkan kata kunci"
        : en ? "No articles found" : "Artikel tidak ditemukan"}
        description={search ? en ? "Try a shorter keyword or another category." : "Coba kata kunci yang lebih singkat atau kategori lain."
          : archive ? en ? "Explore another category or browse the full archive." : "Jelajahi kategori lain atau buka arsip lengkap." : undefined}
        reset={archive ? { href: href("/articles", common), label: en ? "Reset filters" : "Reset filter" } : search || taxonomy ? { href: href(taxonomy && search ? pathname : "/articles", scope),
          label: taxonomy && search ? en ? "Clear search" : "Hapus pencarian" : en ? "Browse all articles" : "Jelajahi Semua Artikel" } : undefined} />}
    {pages > 1 && page <= pages && <ArchivePagination page={page} pages={pages} pageUrl={pageUrl} locale={locale} />}
    </div></div>}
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
  const linkClass = "inline-grid h-10 min-w-10 tabular-nums place-items-center rounded-xl border border-rule bg-card px-2 font-medium text-ink hover:bg-[var(--color-hover)]";
  return <nav className="mt-8 flex flex-wrap items-center justify-center gap-1.5 text-sm" aria-label={en ? "Pagination" : "Halaman artikel"}>
    {page > 1 && <a className={linkClass} href={pageUrl(page - 1)} rel="prev" aria-label={en ? "Previous page" : "Halaman sebelumnya"}>‹</a>}
    {numbers.map((number, index) => <span key={number} className="inline-flex items-center gap-1.5">
      {index > 0 && number - numbers[index - 1] > 1 && <span className="px-1 text-muted" aria-hidden="true">…</span>}
      <a href={pageUrl(number)} aria-label={(en ? "Page " : "Halaman ") + number} aria-current={number === page ? "page" : undefined}
        className={number === page
          ? "inline-grid h-10 min-w-10 tabular-nums place-items-center rounded-xl bg-accent px-2 font-semibold text-[var(--color-on-accent)]" : linkClass}>{number}</a>
    </span>)}
    {page < pages && <a className={linkClass} href={pageUrl(page + 1)} rel="next" aria-label={en ? "Next page" : "Halaman berikutnya"}>›</a>}
  </nav>;
}
