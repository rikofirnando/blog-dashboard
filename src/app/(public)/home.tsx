import { author as creator } from "@/lib/site-social";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { Icon } from "@/components/ui/icon";
import { publicDocument, publicPage } from "@/server/render/public-document";
import { pageNumber } from "@/lib/public-input";
import { blogBrand, siteUrl } from "@/lib/public-seo";
import { cachedBlogCategories, cachedBrowse, cachedCategoryPreviews } from "@/server/services/public-cache";
import { ArticleCards } from "./article-cards";
import { EmptyState, SearchBar, SectionHeader } from "./public-ui";
import { Shell } from "./shell";

export function Home(request: Request) {
  const query = new URL(request.url).searchParams;
  const locale = query.get("lang") === "en" ? "en" : "id";
  const en = locale === "en";
  const lang = en ? { lang: "en" } : undefined;
  const page = query.get("page");
  if (page !== null) {
    const number = pageNumber.parse(page);
    const params = new URLSearchParams({ ...(lang ?? {}), ...(number > 1 && { page: String(number) }) });
    return new Response(null, { status: 308, headers: { Location: "/articles" + (params.size ? "?" + params : "") } });
  }
  return publicPage(async () => {
    const [latest, featured, categoryRows, categories, email] = await Promise.all([
      cachedBrowse({ latest: true, limit: 12, metrics: true }),
      cachedBrowse({ latest: true, featured: true, limit: 3, metrics: true }),
      cachedCategoryPreviews(),
      cachedBlogCategories(), getSiteProfile().then(site => site.email).catch(() => ""),
    ]);
    const byCategory = Map.groupBy(categoryRows, (row) => row.categorySlug);
    const canonical = siteUrl("/");
    return publicDocument(<Shell total={latest.count} email={email} locale={locale} currentPath="/" categories={categories}><div className="public-home">
      <section className="public-hero public-motif" aria-labelledby="home-title" data-testid="home-hero-section">
        <div className="public-hero-copy">
          <p className="public-pill"><Icon name="codeBlock" />{en ? "Networks • Servers & Cloud • DevOps • QA • Security" : "Jaringan • Server & Cloud • DevOps • QA • Security"}</p>
          <h1 id="home-title">{en ? "Explore technology, one experiment at a time." : "Ngulik teknologi, biar makin ngerti."}</h1>
          <div className="public-intro space-y-3">
            <p>{en ? "Learning technology can be simple. Here I share experiences, tutorials and notes on networking, servers, virtualization, cloud, DevOps, Quality Assurance, web development and security." : "Belajar dan mengenal dunia teknologi nggak harus selalu rumit. Di sini, saya berbagi pengalaman, tutorial, dan catatan seputar jaringan, server, virtualisasi, cloud, DevOps, Quality Assurance, pengembangan web hingga security."}</p>
            <p>{en ? "I use plain language and practical examples you can try, from the basics to deeper technical topics." : "Semua dibahas dengan bahasa yang santai, penjelasan yang mudah dipahami, dan contoh best practice yang bisa langsung dicoba. Mulai dari hal sederhana sampai pembahasan teknis yang lebih dalam."}</p>
            <p><strong className="font-semibold text-white">{en ? "Come explore with me. What we learn means more when we share it." : "Yuk, ngulik bareng bersama saya, tambah wawasan, dan belajar hal baru. Karena setiap hal yang dipelajari akan lebih berarti ketika bisa dibagikan."}</strong></p>
          </div>
          <SearchBar locale={locale} params={lang} testId="home-articles-search" />
          {categories.length > 0 && <nav className="public-quick-categories" aria-label={en ? "Explore by category" : "Jelajahi per kategori"}>
            {categories.slice(0, 6).map(({ slug, name }) => <a className="public-pill" key={slug} href={"/category/" + slug + (en ? "?lang=en" : "")}><Icon name="tag" small />{name}</a>)}
          </nav>}
        </div>
        <div className="public-hero-art" aria-hidden="true">
          <svg viewBox="0 0 400 360" fill="none" focusable="false">
            <path className="public-map-grid" d="M40 90 200 18l160 72v176l-160 76-160-76V90Zm0 0 160 76 160-76M200 166v176M40 178l160-76 160 76M40 178l160 76 160-76M120 54v174l160 76M280 54v174l-160 76" />
            <path className="public-map-path" d="m81 200 80-38v-51l79-37 79 38v87l-80 38v40l-78-37v-38l-80 38v-40Z" />
            <path className="public-map-wave" d="M103 166h42l19-34 28 76 28-53 14 11h62" />
            <circle cx="81" cy="200" r="6" /><circle cx="240" cy="74" r="6" /><circle cx="319" cy="199" r="6" /><circle cx="239" cy="277" r="6" />
          </svg>
        </div>
      </section>
      <section aria-labelledby="latest-posts">
        <SectionHeader id="latest-posts" icon="articles" title={en ? "Latest articles" : "Postingan Terbaru"} href={"/articles" + (en ? "?lang=en" : "")} locale={locale} />
        {latest.rows.length ? <ArticleCards rows={latest.rows} heading="h3" locale={locale} /> : <EmptyState title={en ? "No articles yet" : "Belum ada artikel"} />}
      </section>
      {featured.rows.length > 0 && <section className="public-featured" aria-labelledby="featured-posts">
        <SectionHeader id="featured-posts" icon="star" title={en ? "Featured" : "Unggulan"} href={"/articles?featured=true" + (en ? "&lang=en" : "")} locale={locale} />
        <ArticleCards rows={featured.rows} heading="h3" locale={locale} />
      </section>}
      <div id="categories" className="public-home-categories">{[...byCategory].map(([slug, rows]) => <section key={slug} aria-labelledby={"category-" + slug}>
        <SectionHeader id={"category-" + slug} icon="folder" title={rows[0].category} href={"/category/" + slug + (en ? "?lang=en" : "")} locale={locale} />
        <ArticleCards rows={rows} heading="h3" locale={locale} />
      </section>)}</div>
    </div></Shell>, {
      title: en ? "Technology Blog" : "Blog Teknologi",
      description: en ? "Explore networking, servers, virtualization, cloud, DevOps, QA, web development and security through practical tutorials and field notes from Riko." : "Belajar jaringan, server, virtualisasi, cloud, DevOps, QA, pengembangan web, dan security lewat tutorial santai dan catatan praktik bersama Riko Firnando.",
      canonical, language: locale, alternate: { id: canonical },
      structuredData: {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: blogBrand,
        url: canonical,
        author: creator,
        publisher: creator,
      },
    });
  });
}
