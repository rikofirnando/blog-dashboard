import { stripEmDash } from "@/lib/display-text";
import { publicAds } from "@/server/services/ads";
import { articleSlot } from "@/server/render/article-ads";
import { presentArticleHtml } from "@/server/render/article-presentation";
import { reactionOptions } from "@/lib/public-engagement";
import { publicDocument, publicNotFound, publicPage } from "@/server/render/public-document";
import { ArticleShareBar } from "@/components/article/share";
import { Icon } from "@/components/ui/icon";
import { ArticleCards } from "../../article-cards";
import { ArticleView } from "@/components/article/presentation";
import { slug } from "@/lib/article-input";
import { articleCover, publicRedirect } from "@/server/services/public-blog";
import { articleCanonical, articlePath, metadataText, siteUrl, wibDate } from "@/lib/public-seo";
import { cachedArticle, cachedArticleLinks } from "@/server/services/public-cache";
import { formatDate } from "../../shell";
import { PublicShell } from "../../public-shell";

type Props = { params: Promise<{ permalink: string }> };
export const dynamic = "force-dynamic";
export function GET(_request: Request, { params }: Props) {
  return publicPage(() => renderArticle(params));
}

async function renderArticle(params: Props["params"]) {
  const key = slug.safeParse((await params).permalink);
  const redirect = key.success ? await publicRedirect(key.data) : undefined;
  if (redirect) return new Response(null, { status: 301, headers: { Location: articlePath(redirect), "Cache-Control": "no-store" } });
  const record = key.success ? await cachedArticle(key.data) : null;
  if (!record) return publicNotFound();
  const article = { ...record, title: stripEmDash(record.title), seoTitle: record.seoTitle && stripEmDash(record.seoTitle) };
  const locale = article.language === "en" ? "en" : "id";
  const en = locale === "en";
  const delivery = publicAds({ page: "article", device: "desktop", category: article.categoryId ?? undefined }, true).catch(() => null);
  const [{ translations, related, previous, next }, ads, html] = await Promise.all([
    cachedArticleLinks(article),
    delivery,
    delivery.then(plan => presentArticleHtml(article.html, locale, { deferVimeo: true, middle: plan ? {
      minParagraphs: plan.minParagraphs, afterParagraph: plan.afterParagraph, attributes: articleSlot(plan, "middle"),
    } : undefined })),
  ]);
  const rail = ads && articleSlot(ads, "right");
  const hasRightRail = rail && "--desktop-height" in rail.style;
  const publication = new Date(article.publishedAt!);
  const updated = new Date(Math.max(+publication, +new Date(article.updatedAt)));
  const published = wibDate(publication);
  const modified = wibDate(updated);
  const ownUrl = siteUrl(articlePath(article.permalink));
  const url = articleCanonical(article.permalink, article.canonical);
  const seoTitle = metadataText(article.seoTitle) ?? article.title;
  const titleDetail = article.matchingTitle === 2 ? article.permalink : article.matchingTitle === 1 ? formatDate(publication, locale) : undefined;
  const description = stripEmDash(metadataText(article.description) ?? metadataText(article.excerpt) ?? article.title);
  const socialImage = siteUrl("/og/" + article.permalink + ".png");
  const cover = articleCover(article);
  const author = article.author && article.authorId
    ? { name: stripEmDash(article.author.trim()), href: "/author/" + article.authorId + (en ? "?lang=en" : "") } : undefined;
  const variants = translations.filter((item) => item.language !== locale);
  const indexableVariants = variants.flatMap((item) => {
    if (item.noindex || item.redirected || !slug.safeParse(item.permalink).success) return [];
    const href = siteUrl(articlePath(item.permalink));
    return articleCanonical(item.permalink, item.canonical) === href ? [[item.language, href]] : [];
  });
  const alternate = !article.noindex && url === ownUrl && indexableVariants.length
    ? { [locale]: ownUrl, ...Object.fromEntries(indexableVariants) } : undefined;
  const category = article.category && article.categorySlug
    ? { name: stripEmDash(article.category), href: "/category/" + article.categorySlug + (en ? "?lang=en" : "") }
    : { name: en ? "No category" : "Tanpa kategori" };
  const categoryCrumb = {
    name: category.href ? category.name : en ? "Categories" : "Kategori",
    href: category.href ?? (en ? "/category?lang=en" : "/category"),
  };
  const pdf = article.html.includes("<article-pdf");
  const pdfOrigins = pdf ? Array.from(article.html.matchAll(/<article-pdf\b[^>]*><a href="(https:\/\/[^"/?#]+)[/?#"]/gi), (match) => match[1]) : [];
  const headings = Array.isArray(article.toc) ? (article.toc as { id: string; level: number; text: string }[])
    .filter((entry) => entry.level >= 2 && entry.level <= 3) : [];
  const sections = headings.length >= 2 ? headings : [];
  const stats = { "@context": "https://schema.org", "@graph": [
    { "@type": "BlogPosting", headline: article.title, description, inLanguage: locale,
      author: author?.name ? { "@type": "Person", name: author.name, url: siteUrl(author.href) } : undefined, datePublished: published,
      dateModified: modified, mainEntityOfPage: url, image: cover ? siteUrl(cover.url) : socialImage },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: en ? "Home" : "Beranda", item: siteUrl("/") },
      { "@type": "ListItem", position: 2, name: categoryCrumb.name, item: siteUrl(categoryCrumb.href) },
      { "@type": "ListItem", position: 3, name: article.title, item: url },
    ] },
  ] };
  const reactions = <section data-article-reactions={article.id} data-testid="article-reactions-panel" aria-labelledby="article-reactions-title" className="public-reactions grid gap-3">
    <h2 id="article-reactions-title" className="text-sm font-semibold">{en ? "Finished reading? Leave a reaction" : "Selesai membaca? Berikan apresiasi Anda"}</h2>
    <div className="flex flex-wrap gap-2">
      {Object.entries(reactionOptions).map(([key, [emoji, id, label]]) => <button key={key} type="button" disabled data-reaction={key}
        title={en ? label : id} aria-pressed={false} className="public-reaction">
        <span aria-hidden="true">{emoji}</span><span className="sr-only">{en ? label : id}</span><span data-count className="public-reaction-count tabular-nums" hidden />
      </button>)}
    </div>
    <p role="status" className="empty:hidden text-sm text-muted" />
  </section>;
  const commentSection = article.commentMode !== "disallow_hide" ? <section id="komentar" aria-labelledby="comments-title" data-comments={article.permalink}
    data-sitekey={process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : undefined} className="mt-6 scroll-mt-24 space-y-4 border-t border-rule pt-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="comments-title" className="flex items-center gap-2 text-xl font-semibold"><span className="public-icon-tile"><Icon name="comment" /></span>
        {en ? "Comments" : "Komentar"}<span data-comment-count className="public-count" hidden /></h2>
      {article.commentMode === "allow" && <button type="button" data-comment-open data-testid="article-comment-toggle" hidden aria-expanded={false} aria-controls="comment-form"
        className="!hidden public-button public-secondary">
        <Icon name="comment" />{en ? "Write a comment" : "Tulis Komentar"}
      </button>}
    </div>
    <p role="status" data-comment-result className="empty:hidden text-sm text-muted" />
    {article.commentMode === "allow" && <div data-comment-form-home>
      <form id="comment-form" method="post" action="/api/public/comments" data-comment-form hidden inert className="public-comment-form rounded-card border border-rule bg-card p-4">
        <div className="grid gap-3">
          <div className="flex items-center gap-2 font-semibold text-accent"><Icon name="comment" />{en ? "Write a comment" : "Tulis Komentar"}</div>
          <p data-reply-label hidden className="text-sm text-muted" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-sm">{en ? "Name" : "Nama"} <input className="mt-1 block w-full rounded border border-rule bg-paper p-2" name="name" autoComplete="name" placeholder={en ? "Optional" : "Opsional"} maxLength={80} /></label>
            <label className="min-w-0 text-sm"><span data-comment-email-label>{en ? "Email (optional)" : "Email (opsional)"}</span> <input className="mt-1 block w-full rounded border border-rule bg-paper p-2" name="email" type="email" autoComplete="email" maxLength={254} /></label>
          </div>
          <label className="sr-only" aria-hidden="true">Company <input name="company" tabIndex={-1} autoComplete="off" /></label>
          <label className="text-sm">{en ? "Comment" : "Komentar"} <textarea className="mt-1 block w-full rounded border border-rule bg-paper p-2" name="body" rows={3} required maxLength={2000} aria-describedby="comment-counter" /></label>
          <span id="comment-counter" data-comment-counter className="-mt-2 text-right text-sm tabular-nums text-muted">0 / 2000</span>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="anonymous" />{en ? "Send anonymously" : "Kirim sebagai Anonim"}</label>
          <div data-turnstile />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="public-button public-primary">{en ? "Send comment" : "Kirim Komentar"}</button>
            <button type="button" data-comment-cancel className="public-button public-secondary">{en ? "Cancel" : "Batal"}</button>
          </div>
          <p role="status" data-comment-status className="empty:hidden text-sm text-muted" />
        </div>
      </form>
    </div>}
    <div data-comment-list aria-live="polite" />
  </section> : null;
  return publicDocument(await PublicShell({ locale, adPage: "article", children: <>
    <div data-reading-bar aria-hidden="true" className="fixed inset-x-0 top-0 pointer-events-none z-[51] h-1 origin-left scale-x-0 bg-accent" />
    <div className="public-article-crumbs">
      <nav aria-label={en ? "Breadcrumb" : "Jejak navigasi"}>
        <ol>
          <li><a href={en ? "/?lang=en" : "/"}>{en ? "Home" : "Beranda"}</a></li>
          <li><Icon name="next" small /><a href={categoryCrumb.href}>{categoryCrumb.name}</a></li>
          <li className="min-w-0" aria-current="page"><Icon name="next" small /><span className="truncate">{article.title}</span></li>
        </ol>
      </nav>
      {variants.map((row) =>
        <a key={row.permalink} className="public-pill" href={articlePath(row.permalink)} hrefLang={row.language} lang={row.language}>
          <Icon name="globe" small />{row.language === "en" ? "Read in English" : "Baca dalam Bahasa Indonesia"}
        </a>)}
    </div>
    <div data-article-ad-layout data-ads-right={hasRightRail ? "" : undefined} data-ad-plan={ads ? JSON.stringify(ads) : undefined} data-ad-category={article.categoryId ?? undefined} data-with-toc={sections.length ? "" : undefined} className="public-reading-layout">
      {sections.length > 0 && <aside className="public-toc lg:sticky lg:self-start" data-testid="article-toc-panel">
        <progress data-toc-progress className="public-toc-progress block w-full" value={0} max={100} aria-label={en ? "Reading progress" : "Progres baca"} />
        <details data-article-toc className="public-toc-card rounded-card border border-rule bg-card p-4">
          <summary className="public-toc-summary flex cursor-pointer list-none items-center gap-2 py-1 text-sm font-semibold">
            <Icon name="articles" />{en ? "Contents" : "Daftar Isi"}<span data-toc-percent aria-hidden="true" className="ml-auto text-xs tabular-nums text-muted">0%</span><span aria-hidden="true" className="public-toc-chevron">⌄</span>
          </summary>
          <nav data-toc-scroll aria-label={en ? "Contents" : "Daftar Isi"} className="public-toc-index mt-1.5 space-y-px overflow-y-auto overscroll-contain pr-1 text-sm">
            {sections.map((entry) => <a key={entry.id} href={"#" + encodeURIComponent(entry.id)}
              className="public-toc-link block py-1 text-muted hover:text-accent" style={{ paddingLeft: 7 + (entry.level - 2) * 8 }}>{stripEmDash(entry.text)}</a>)}
          </nav>
        </details>
      </aside>}
      <ArticleView topAd={ads && <div {...articleSlot(ads, "top")} />} bottomAd={ads && <div {...articleSlot(ads, "bottom")} />}
        prioritizeCover views={article.views} category={category}
        share={<ArticleShareBar en={en} title={article.title} url={url} />} reactions={reactions} afterShare={<>
    {(previous || next) && <nav aria-label={en ? "Adjacent articles" : "Navigasi antarartikel"}
      data-testid="article-adjacent-navigation" className="mt-6 grid w-full min-w-0 gap-3 sm:grid-cols-2">
      {([["prev", previous, en ? "← Previous" : "← Sebelumnya"],
        ["next", next, en ? "Next →" : "Selanjutnya →"]] as const).map(([rel, post, label]) =>
        post && <a key={rel} rel={rel} href={articlePath(post.permalink)}
          className="min-w-0 break-words rounded-card border border-rule bg-card p-4 adjacent-post">
          <span className="public-eyebrow">{label}</span><strong className="line-clamp-2">{stripEmDash(post.title)}</strong>
        </a>)}
    </nav>}
    {commentSection}</>} publication={{ value: published, label: formatDate(publication, locale) }}
        author={author} data={{ title: article.title, language: locale, readingMinutes: article.readingMinutes, html, cover }} />
      {rail && <div {...rail} />}
    </div>
    <div className="w-full max-w-none min-w-0 space-y-7">
      {+updated - +publication >= 86_400_000 && <p className="text-sm text-muted">{en ? "Updated" : "Diperbarui"} <time dateTime={modified}>{formatDate(updated, locale)}</time></p>}
      {article.seriesSlug && <a className="font-semibold text-accent underline" href={"/series/" + article.seriesSlug + (en ? "?lang=en" : "")}>{article.seriesTitle && stripEmDash(article.seriesTitle)}</a>}
    </div>
    {related.length > 0 && <section aria-labelledby="related-title" className="my-8 space-y-4">
      <h2 id="related-title" className="font-display text-2xl font-bold">{en ? "Related articles" : "Artikel Terkait"}</h2>
      <ArticleCards rows={related} locale={locale} heading="h3" />
      <div className="flex justify-center">
        <a href="/articles" className="rounded-lg border border-rule bg-card px-4 py-2 font-semibold text-accent hover:bg-[var(--color-hover)]">
          {en ? "All articles" : "Semua Artikel"}
        </a>
      </div>
    </section>}

    <div data-public-toast className="public-toast" role="status" aria-live="polite" />
    <script src="/public-share.js" type="module" defer />
    <script src="/public-engagement.js" type="module" defer />
    <script src="/public-article.js" type="module" defer />
    <script src="/code-tools/article-controls.js" type="module" defer />
    {article.html.includes("<pre") && <script src="/code-tools/toolbar.js" type="module" defer />}
    {article.html.includes("<article-audio>") && <script src="/article-audio.js" defer />}
    {pdf && <script src="/article-pdf.js" type="module" defer />}
    {article.html.includes("<video") && <script src="/article-video.js" defer />}
    {article.commentMode !== "disallow_hide" && <script src="/public-comments.js" defer />}
  </> }), {
    title: titleDetail ? seoTitle + " · " + titleDetail : seoTitle,
    language: locale, canonical: url, description,
    robots: article.noindex ? "noindex, follow" : undefined,
    image: socialImage, imageAlt: article.title, structuredData: stats,
    adOrigins: ads?.imageOrigins, published, modified, pdf, pdfOrigins, youtube: html.includes("<article-youtube "), alternate,
  }, 200, "no-store");
}
