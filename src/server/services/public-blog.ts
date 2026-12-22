import type { JSONContent } from "@tiptap/core";
import { and, asc, desc, eq, inArray, isNull, notInArray, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../../db/client";
import { articleReactions, articleVisits, categories, media, postRedirects, posts, postTags, series, tags, users } from "../../db/schema";
import { mediaUrl, responsiveImageSources } from "../../lib/media-path";
import { articleCanonical, articlePath, collectionIsIndexable, siteUrl } from "../../lib/public-seo";
import { slug as publicSlug } from "../../lib/article-input";

export const publicPost = and(eq(posts.status, "published"), isNull(posts.deletedAt), sql`${posts.publishedAt} <= now()`)!;
export { siteUrl };
const label = sql<string[]>`ARRAY(SELECT ${tags.name} FROM ${postTags} JOIN ${tags} ON ${tags.id} = ${postTags.tagId} WHERE ${postTags.postId} = ${posts.id} ORDER BY ${tags.name})`;
const tagLinks = sql<{ name: string; slug: string }[]>`COALESCE((SELECT jsonb_agg(jsonb_build_object('name', ${tags.name}, 'slug', ${tags.slug}) ORDER BY ${tags.name})
 FROM ${tags} JOIN ${postTags} ON ${postTags.tagId} = ${tags.id} WHERE ${postTags.postId} = ${posts.id}), '[]'::jsonb)`;
const viewCount = sql<number | null>`(SELECT sum(${articleVisits.views}) FROM ${articleVisits} WHERE ${articleVisits.postId} = ${posts.id})`.mapWith(Number);
const reactionCount = sql<number | null>`(SELECT nullif(count(*), 0) FROM ${articleReactions}
  WHERE ${articleReactions.postId} = ${posts.id})`.mapWith(Number);
const cardFields = {
  id: posts.id, title: posts.title, permalink: posts.permalink, language: posts.language, publishedAt: posts.publishedAt,
  readingMinutes: posts.readingMinutes,
  coverAlt: posts.coverAlt, coverMediaAlt: media.altText, coverPath: media.storagePath, variants: media.variants, width: media.width, height: media.height,
};
const fields = {
  ...cardFields, authorId: posts.authorId, updatedAt: posts.updatedAt, excerpt: posts.excerpt, featured: posts.isFeatured,
  category: categories.name, categorySlug: categories.slug, tags: label, tagLinks,
};
const cover = and(eq(media.id, posts.coverMediaId), eq(media.status, "ready"));
export const taxonomies = { category: categories, tag: tags, series };

export async function publicTaxonomy(kind: keyof typeof taxonomies, slug: string) {
  const table = taxonomies[kind];
  const [row] = await getDb().select({
    id: table.id, title: "title" in table ? table.title : table.name, description: table.description,
  }).from(table).where(eq(table.slug, slug));
  return row;
}

export type BlogFilter = { language?: "id" | "en"; category?: string; series?: string; tag?: string; search?: string; authorId?: string; page?: number; limit?: number; latest?: boolean; featured?: boolean; sort?: "latest" | "popular" | "reading"; metrics?: boolean };
function filters(value: BlogFilter) {
  return [publicPost, value.featured ? eq(posts.isFeatured, true) : undefined, value.authorId ? eq(posts.authorId, value.authorId) : undefined, value.language ? eq(posts.language, value.language) : undefined,
    value.category ? eq(posts.categoryId, value.category) : undefined,
    value.series ? eq(posts.seriesId, value.series) : undefined,
    value.tag ? sql`EXISTS (SELECT 1 FROM ${postTags} WHERE ${postTags.postId} = ${posts.id} AND ${postTags.tagId} = ${value.tag})` : undefined];
}

function activePostRedirects(db: ReturnType<typeof getDb>) {
  return db.select({ previous: postRedirects.oldPermalink, target: posts.permalink }).from(postRedirects)
    .innerJoin(posts, and(eq(postRedirects.postId, posts.id), publicPost)).as("active_post_redirects");
}

export async function browsePosts(filter: BlogFilter = {}) {
  const { page = 1, limit = 10, search } = filter;
  const db = getDb();
  const queryFor = (config: "english" | "simple") => sql`websearch_to_tsquery(${config}::regconfig, ${config === "simple" ? sql`unaccent(${search ?? ""})` : sql`${search ?? ""}`})`;
  const needle = sql`CASE WHEN ${posts.language} = 'en' THEN ${queryFor("english")} ELSE ${queryFor("simple")} END`;
  const terms = search ? sql`((${posts.language}='en' AND ${posts.searchVector} @@ ${queryFor("english")}) OR
    (${posts.language}='id' AND ${posts.searchVector} @@ ${queryFor("simple")}))` : undefined;
  async function fetchPage(condition?: SQL, rank?: SQL) {
    const where = and(...filters(filter), condition);
    const [rows, [{ count }]] = await Promise.all([
      db.select({ ...fields, views: filter.metrics ? viewCount : sql<null>`NULL`,
        reactions: filter.metrics ? reactionCount : sql<null>`NULL`,
        highlighted: search && condition === terms ? sql<string>`ts_headline(CASE WHEN ${posts.language}='en' THEN 'english'::regconfig ELSE 'simple'::regconfig END,
          coalesce(${posts.excerpt}, ${posts.title}), ${needle}, 'StartSel=⟦, StopSel=⟧, MaxWords=28, MinWords=8')` : sql<null>`NULL`,
      }).from(posts).leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(media, cover).where(where)
        .orderBy(filter.sort === "popular" ? sql`${viewCount} DESC NULLS LAST`
          : filter.sort === "reading" ? asc(posts.readingMinutes)
          : filter.sort === "latest" ? desc(posts.publishedAt)
          : rank ?? (filter.series ? asc(posts.seriesOrder) : filter.latest ? desc(posts.publishedAt) : desc(posts.isFeatured)),
          desc(posts.publishedAt), asc(posts.id))
        .limit(limit).offset((page - 1) * limit),
      db.select({ count: sql<number>`count(*)::int` }).from(posts).where(where),
    ]);
    return { rows, count };
  }
  const primary = await fetchPage(terms, search ? sql`ts_rank(${posts.searchVector}, ${needle}) DESC` : undefined);
  if (!search || primary.count) return primary;
  return fetchPage(sql`(${posts.title} % ${search} OR word_similarity(${search}, ${posts.title}) >= 0.45)`,
    sql`greatest(similarity(${posts.title}, ${search}), word_similarity(${search}, ${posts.title})) DESC`);
}

export async function publicPostCount() {
  const [row] = await getDb().select({ total: sql<number>`count(*)::int` }).from(posts).where(publicPost);
  return row.total;
}

export function publicBlogTags() {
  return getDb().select({ slug: tags.slug, name: tags.name, count: sql<number>`count(*)::int` })
    .from(tags).innerJoin(postTags, eq(postTags.tagId, tags.id))
    .innerJoin(posts, and(publicPost, eq(posts.id, postTags.postId)))
    .groupBy(tags.id).orderBy(asc(tags.name));
}

export function publicBlogCategories() {
  return getDb().select({ slug: categories.slug, name: categories.name,
    count: sql<number>`count(*)::int` })
    .from(categories).innerJoin(posts, and(publicPost, eq(posts.categoryId, categories.id)))
    .groupBy(categories.id, categories.slug, categories.name).orderBy(sql`lower(${categories.slug}) = 'uncategorized'`, asc(categories.name), asc(categories.slug));
}

export async function hasPublicArticleViews() {
  const [row] = await getDb().select({ post: articleVisits.postId }).from(articleVisits)
    .innerJoin(posts, and(publicPost, eq(posts.id, articleVisits.postId))).limit(1);
  return Boolean(row);
}

export async function publicCategoryPreviews() {
  const db = getDb();
  const preview = db.select({ ...cardFields, excerpt: posts.excerpt, views: viewCount.as("views"), reactions: reactionCount.as("reactions") }).from(posts).leftJoin(media, cover)
    .where(and(publicPost, eq(posts.categoryId, categories.id)))
    .orderBy(desc(posts.publishedAt), asc(posts.id)).limit(3).as("preview");
  return db.select({ id: preview.id, title: preview.title, permalink: preview.permalink, language: preview.language,
    publishedAt: preview.publishedAt, readingMinutes: preview.readingMinutes, coverAlt: preview.coverAlt, coverMediaAlt: preview.coverMediaAlt, variants: preview.variants,
    coverPath: preview.coverPath, excerpt: preview.excerpt, views: preview.views, reactions: preview.reactions, width: preview.width, height: preview.height, category: categories.name, categorySlug: categories.slug })
    .from(categories).innerJoinLateral(preview, sql`true`)
    .orderBy(asc(categories.name), asc(categories.slug), desc(preview.publishedAt), asc(preview.id));
}

export async function readPublicArticle(permalink: string) {
  const db = getDb();
  const competing = alias(posts, "competing_title");
  const seoText = (title: SQLWrapper, override: SQLWrapper) =>
    sql`lower(btrim(regexp_replace(coalesce(nullif(btrim(${override}), ''), ${title}), '[[:space:]]+', ' ', 'g')))`;
  const dateInWib = (date: SQLWrapper) => sql`(${date} AT TIME ZONE 'Asia/Jakarta')::date`;
  const matchingTitle = sql<number>`(SELECT coalesce(max(
    CASE WHEN ${dateInWib(competing.publishedAt)} = ${dateInWib(posts.publishedAt)} THEN 2 ELSE 1 END), 0)
    FROM ${posts} AS ${sql.identifier("competing_title")}
    WHERE ${competing.id} <> ${posts.id} AND ${competing.status} = 'published'
      AND ${competing.deletedAt} IS NULL AND ${competing.publishedAt} <= now() AND ${competing.noindex} = false
      AND ${seoText(competing.title, competing.seoTitle)} = ${seoText(posts.title, posts.seoTitle)})`;
  const [entry] = await db.select({
    ...fields, views: viewCount, author: users.name, authorId: users.id, html: posts.contentHtml, toc: posts.toc, seoTitle: posts.seoTitle, description: posts.metaDescription,
    canonical: posts.canonicalUrl, noindex: posts.noindex, matchingTitle, commentMode: posts.commentMode, categoryId: posts.categoryId,
    seriesId: posts.seriesId, seriesTitle: series.title, seriesSlug: series.slug, group: posts.translationGroupId,
  }).from(posts).leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(media, cover)
    .leftJoin(users, eq(posts.authorId, users.id)).leftJoin(series, eq(posts.seriesId, series.id))
    .where(and(publicPost, eq(posts.permalink, permalink)));
  if (entry && /<pre\s+class="shiki/.test(entry.html)) {
    const [source] = await db.select({ content: posts.contentJson }).from(posts)
      .where(and(publicPost, eq(posts.id, entry.id), eq(posts.contentHtml, entry.html)));
    if (source) {
      const { withLegacyCodeLanguages } = await import("../render/article");
      entry.html = withLegacyCodeLanguages(entry.html, source.content as JSONContent);
    }
  }
  return entry;
}
export type PublicArticle = NonNullable<Awaited<ReturnType<typeof readPublicArticle>>>;

export async function articleLinks(article: PublicArticle) {
  const db = getDb();
  const redirects = activePostRedirects(db);
  const redirected = inArray(posts.permalink, db.select({ permalink: redirects.previous }).from(redirects));
  const mini = { title: posts.title, permalink: posts.permalink, language: posts.language };
  const sameTags = sql<number>`(SELECT count(*) FROM ${postTags} pt WHERE pt.post_id=${posts.id}
    AND pt.tag_id IN (SELECT tag_id FROM post_tags WHERE post_id=${article.id}))`;
  const sameCategory = article.categoryId ? eq(posts.categoryId, article.categoryId) : sql`false`;
  const publicationOrder = sql`(${posts.publishedAt}, ${posts.id})`;
  const current = sql`(SELECT current_post.published_at, current_post.id FROM posts current_post WHERE current_post.id = ${article.id})`;
  const nearby = and(publicPost, eq(posts.language, article.language), eq(posts.noindex, false));
  const [translations, related, [previous], [next]] = await Promise.all([
    article.group ? db.select({ ...mini, canonical: posts.canonicalUrl, noindex: posts.noindex, redirected }).from(posts)
      .where(and(publicPost, eq(posts.translationGroupId, article.group))) : [],
    db.select({ ...cardFields, excerpt: posts.excerpt, views: viewCount, reactions: reactionCount, category: categories.name, categorySlug: categories.slug }).from(posts)
      .leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(media, cover)
      .where(and(publicPost, sql`${posts.id} <> ${article.id}`))
      .orderBy(sql`${sameTags} DESC`, sql`CASE WHEN ${sameCategory} THEN 1 ELSE 0 END DESC`,
        sql`CASE WHEN ${posts.language} = ${article.language} THEN 1 ELSE 0 END DESC`, desc(posts.publishedAt), asc(posts.id)).limit(3),
    db.select(mini).from(posts).where(and(nearby, sql`${publicationOrder} < ${current}`))
      .orderBy(desc(posts.publishedAt), desc(posts.id)).limit(1),
    db.select(mini).from(posts).where(and(nearby, sql`${publicationOrder} > ${current}`))
      .orderBy(asc(posts.publishedAt), asc(posts.id)).limit(1),
  ]);
  return { translations, related, previous, next };
}

export function articleCover(row: { coverPath: string | null; coverAlt: string | null; coverMediaAlt?: string | null;
  variants?: unknown; width: number | null; height: number | null }) {
  if (!row.coverPath) return;
  const url = mediaUrl(row.coverPath);
  if (url) return { url, alt: row.coverAlt ?? row.coverMediaAlt ?? "", width: row.width, height: row.height,
    srcSet: responsiveImageSources(row.coverPath, row.variants, row.width) };
}

export async function sitemapItems() {
  const db = getDb();
  const count = sql<number>`count(*)::int`;
  const redirects = activePostRedirects(db);
  const activeRedirectPaths = db.select({ permalink: redirects.previous }).from(redirects);
  const [articles, groups, labels, sequences, [english]] = await Promise.all([
    db.select({ permalink: posts.permalink, canonical: posts.canonicalUrl,
      lastModified: sql<Date>`greatest(${posts.updatedAt}, ${posts.publishedAt})`.mapWith(posts.updatedAt) })
      .from(posts).where(and(publicPost, eq(posts.noindex, false), notInArray(posts.permalink, activeRedirectPaths))).orderBy(asc(posts.permalink)),
    db.select({ slug: categories.slug, count }).from(categories)
      .innerJoin(posts, and(publicPost, eq(posts.categoryId, categories.id))).groupBy(categories.slug).orderBy(categories.slug),
    db.select({ slug: tags.slug, count }).from(tags).innerJoin(postTags, eq(postTags.tagId, tags.id))
      .innerJoin(posts, and(publicPost, eq(posts.id, postTags.postId))).groupBy(tags.slug).orderBy(tags.slug),
    db.select({ slug: series.slug, count }).from(series)
      .innerJoin(posts, and(publicPost, eq(posts.seriesId, series.id))).groupBy(series.slug).orderBy(series.slug),
    db.select({ id: posts.id }).from(posts).where(and(publicPost, eq(posts.language, "en"))).limit(1),
  ]);
  return [
    ...["/", "/about", "/privacy", "/articles", "/unduh", "/interview", ...(english ? ["/lang/en"] : [])].map((path) => ({ url: siteUrl(path) })),
    ...articles.flatMap(({ permalink, canonical, lastModified }) => {
      if (!publicSlug.safeParse(permalink).success) return [];
      const url = siteUrl(articlePath(permalink));
      return articleCanonical(permalink, canonical) === url ? [{ url, lastModified }] : [];
    }),
    ...Object.entries({ category: groups, tag: labels, series: sequences }).flatMap(([kind, rows]) =>
      rows.filter(({ slug, count }) => publicSlug.safeParse(slug).success && collectionIsIndexable(kind, count))
        .map(({ slug }) => ({ url: siteUrl("/" + kind + "/" + slug) }))),
  ];
}

export async function publicRedirect(previous: string) {
  const db = getDb();
  const redirects = activePostRedirects(db);
  const [row] = await db.select({ target: redirects.target }).from(redirects).where(eq(redirects.previous, previous));
  return row?.target;
}

export async function publicAuthor(id: string, requestedPage: number, search: string, scope: "author" | "all") {
  const db = getDb();
  const [author] = await db.select({ name: users.name, bio: users.bio, linkedin: users.linkedin, avatarUrl: users.avatarUrl })
    .from(users).where(and(eq(users.id, id), sql`exists (select 1 from ${posts} where ${posts.authorId} = ${users.id} and ${publicPost})`));
  if (!author) return;

  const limit = 12;
  const filter = { authorId: scope === "author" ? id : undefined, search, limit, latest: true };
  const result = await browsePosts({ ...filter, page: requestedPage });
  const pageCount = Math.ceil(result.count / limit);
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  const rows = page === requestedPage || !pageCount ? result.rows : (await browsePosts({ ...filter, page })).rows;
  const otherIds = [...new Set(rows.flatMap((row) => row.authorId && row.authorId !== id ? [row.authorId] : []))];
  const authors = otherIds.length
    ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, otherIds))
    : [];
  const names = new Map(authors.map(({ id, name }) => [id, name]));
  names.set(id, author.name);
  return { author, articles: rows.map((row) => ({ ...row, author: row.authorId ? names.get(row.authorId) : undefined })), page, pageCount };
}

export async function blogCreator() {
  const [creator] = await getDb().select({ name: users.name, bio: users.bio, avatarUrl: users.avatarUrl, linkedin: users.linkedin })
    .from(users).where(and(eq(users.isSuperAdmin, true), eq(users.isActive, true)))
    .orderBy(asc(users.createdAt), asc(users.id)).limit(1);
  return creator;
}
