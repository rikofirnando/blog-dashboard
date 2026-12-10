import { publicDocument, publicPage } from "@/server/render/public-document";
import { pageNumber } from "@/lib/public-input";
import { siteUrl } from "@/server/services/public-blog";
import { cachedBrowse, cachedCategoryPreviews } from "@/server/services/public-cache";
import { ArticleCards } from "./article-cards";
import { Shell } from "./shell";

type CategoryPost = Awaited<ReturnType<typeof cachedCategoryPreviews>>[number];

export function Home(request: Request) {
  const page = new URL(request.url).searchParams.get("page");
  if (page !== null) {
    const number = pageNumber.parse(page);
    return new Response(null, { status: 308, headers: { Location: number > 1 ? "/articles?page=" + number : "/articles" } });
  }
  return publicPage(async () => {
    const [latest, featured, categoryRows] = await Promise.all([
      cachedBrowse({ latest: true, limit: 12 }),
      cachedBrowse({ latest: true, featured: true, limit: 3 }),
      cachedCategoryPreviews(),
    ]);
    const byCategory = Map.groupBy(categoryRows, (row) => row.categorySlug);
    const categories = [...byCategory].map(([slug, rows]) => ({ slug, name: rows[0].category }));
    return publicDocument(<Shell categories={categories}><div className="space-y-8 pt-6 sm:space-y-10 sm:pt-8">
      <section className="blog-hero rounded-card border border-rule px-6 py-10 sm:px-12 sm:py-14">
        <h1 className="max-w-2xl font-display text-4xl font-bold leading-tight tracking-tight sm:text-6xl">Belajar teknologi, langkah demi langkah</h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed sm:text-lg">Panduan praktis dan catatan belajar tentang teknologi, dari jaringan hingga cloud.</p>
        <form action="/search" className="mt-6 flex max-w-xl items-center gap-2 rounded-lg border border-rule bg-card p-1.5 text-ink">
          <label htmlFor="home-search" className="sr-only">Cari artikel</label>
          <input id="home-search" name="q" type="search" maxLength={100} required placeholder="Cari topik atau judul artikel"
            className="min-w-0 flex-1 rounded-md bg-card px-3 py-2.5 placeholder:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" />
          <button className="rounded-md bg-accent px-4 py-2.5 font-semibold text-[var(--color-on-accent)]">Cari</button>
        </form>
      </section>
      <HomeSection id="latest-posts" title="Postingan Terbaru" href="/articles">
        {latest.rows.length ? <ArticleCards rows={latest.rows} heading="h3" /> : <p className="text-muted">Belum ada artikel.</p>}
      </HomeSection>
      {featured.rows.length > 0 && <HomeSection id="featured-posts" title="Unggulan" href="/articles?featured=true" panel>
        <ArticleCards rows={featured.rows} heading="h3" />
      </HomeSection>}
      <div id="categories" className="space-y-8">{[...byCategory].map(([slug, rows]) => <CategorySection key={slug} slug={slug} rows={rows} />)}</div>
    </div></Shell>, { title: "Blog Dashboard", canonical: siteUrl("/") });
  });
}

function CategorySection({ slug, rows }: { slug: string; rows: CategoryPost[] }) {
  return <HomeSection id={"category-" + slug} title={rows[0].category} href={"/category/" + slug} panel>
    <ArticleCards rows={rows} heading="h3" />
  </HomeSection>;
}

function HomeSection({ id, title, href, panel, children }:
  { id: string; title: string; href: string; panel?: boolean; children: React.ReactNode }) {
  return <section aria-labelledby={id} className={panel ? "rounded-card border border-rule p-4 sm:p-6" : undefined}>
    <div className="mb-4 flex items-baseline justify-between gap-4 sm:mb-6">
      <h2 id={id} className="min-w-0 break-words font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
      <a className="shrink-0 text-sm font-semibold text-accent underline underline-offset-4" href={href}>Semua Artikel</a>
    </div>
    {children}
  </section>;
}
