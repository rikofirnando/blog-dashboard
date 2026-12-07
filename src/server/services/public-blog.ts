import type { JSONContent } from "@tiptap/core";
import { and, asc, desc, eq, exists, gt, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { getDb } from "../../db/client";
import { categories, media, postRedirects, posts, postTags, series, tags, users } from "../../db/schema";
import { mediaUrl } from "../../lib/media-path";

export const publicPost = and(eq(posts.status, "published"), isNull(posts.deletedAt), sql`${posts.publishedAt} <= now()`)!;
export const siteUrl = (path: string) => new URL(path, process.env.APP_URL || "http://localhost:3000").href;
const label = sql<string[]>`ARRAY(SELECT ${tags.name} FROM ${postTags} JOIN ${tags} ON ${tags.id} = ${postTags.tagId} WHERE ${postTags.postId} = ${posts.id} ORDER BY ${tags.name})`;
const tagLinks = sql<{ name: string; slug: string }[]>`COALESCE((SELECT jsonb_agg(jsonb_build_object('name', ${tags.name}, 'slug', ${tags.slug}) ORDER BY ${tags.name})
 FROM ${tags} JOIN ${postTags} ON ${postTags.tagId} = ${tags.id} WHERE ${postTags.postId} = ${posts.id}), '[]'::jsonb)`;
const cardFields = {
  id: posts.id, title: posts.title, permalink: posts.permalink, language: posts.language, publishedAt: posts.publishedAt,
  readingMinutes: posts.readingMinutes,
  coverAlt: posts.coverAlt, coverPath: media.storagePath, variants: media.variants, width: media.width, height: media.height,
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
    id: table.id, title: "title" in table ? table.title : table.name,
  }).from(table).where(eq(table.slug, slug));
  return row;
}

export type BlogFilter = { language?: "id" | "en"; category?: string; series?: string; tag?: string; search?: string; authorId?: string; page?: number; limit?: number; latest?: boolean; featured?: boolean };
function filters(value: BlogFilter) {
  return [publicPost, value.featured ? eq(posts.isFeatured, true) : undefined, value.authorId ? eq(posts.authorId, value.authorId) : undefined, value.language ? eq(posts.language, value.language) : undefined,
    value.category ? eq(posts.categoryId, value.category) : undefined,
    value.series ? eq(posts.seriesId, value.series) : undefined,
    value.tag ? sql`EXISTS (SELECT 1 FROM ${postTags} WHERE ${postTags.postId} = ${posts.id} AND ${postTags.tagId} = ${value.tag})` : undefined];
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
      db.select({ ...fields,
        highlighted: search && condition === terms ? sql<string>`ts_headline(CASE WHEN ${posts.language}='en' THEN 'english'::regconfig ELSE 'simple'::regconfig END,
          coalesce(${posts.excerpt}, ${posts.title}), ${needle}, 'StartSel=⟦, StopSel=⟧, MaxWords=28, MinWords=8')` : sql<null>`NULL`,
      }).from(posts).leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(media, cover).where(where)
        .orderBy(rank ?? (filter.series ? asc(posts.seriesOrder) : filter.latest ? desc(posts.publishedAt) : desc(posts.isFeatured)), desc(posts.publishedAt), asc(posts.id))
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

export function publicBlogCategories() {
  const db = getDb();
  return db.select({ slug: categories.slug, name: categories.name }).from(categories)
    .where(exists(db.select({ id: posts.id }).from(posts).where(and(publicPost, eq(posts.categoryId, categories.id)))))
    .orderBy(asc(categories.name), asc(categories.slug));
}

export async function publicCategoryPreviews() {
  const db = getDb();
  const preview = db.select(cardFields).from(posts).leftJoin(media, cover)
    .where(and(publicPost, eq(posts.categoryId, categories.id)))
    .orderBy(desc(posts.publishedAt), asc(posts.id)).limit(3).as("preview");
  return db.select({ id: preview.id, title: preview.title, permalink: preview.permalink, language: preview.language,
    publishedAt: preview.publishedAt, readingMinutes: preview.readingMinutes, coverAlt: preview.coverAlt,
    coverPath: preview.coverPath, width: preview.width, height: preview.height, category: categories.name, categorySlug: categories.slug })
    .from(categories).innerJoinLateral(preview, sql`true`)
    .orderBy(asc(categories.name), asc(categories.slug), desc(preview.publishedAt), asc(preview.id));
}

export async function readPublicArticle(permalink: string) {
  const db = getDb();
  const [entry] = await db.select({
    ...fields, author: users.name, authorId: users.id, html: posts.contentHtml, toc: posts.toc, seoTitle: posts.seoTitle, description: posts.metaDescription,
    canonical: posts.canonicalUrl, noindex: posts.noindex, commentMode: posts.commentMode, categoryId: posts.categoryId,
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
  const mini = { title: posts.title, permalink: posts.permalink, language: posts.language };
  const sameTags = sql<number>`(SELECT count(*) FROM ${postTags} pt WHERE pt.post_id=${posts.id}
    AND pt.tag_id IN (SELECT tag_id FROM post_tags WHERE post_id=${article.id}))`;
  const sameCategory = article.categoryId ? eq(posts.categoryId, article.categoryId) : sql`false`;
  const [translations, sequence, related, earlier, later] = await Promise.all([
    article.group ? db.select(mini).from(posts).where(and(publicPost, eq(posts.translationGroupId, article.group))) : [],
    article.seriesId ? db.select(mini).from(posts).where(and(publicPost, eq(posts.seriesId, article.seriesId)))
      .orderBy(asc(posts.seriesOrder), asc(posts.publishedAt), asc(posts.id)) : [],
    db.select({ ...cardFields, category: categories.name, categorySlug: categories.slug }).from(posts)
      .leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(media, cover)
      .where(and(publicPost, sql`${posts.id} <> ${article.id}`))
      .orderBy(sql`${sameTags} DESC`, sql`CASE WHEN ${sameCategory} THEN 1 ELSE 0 END DESC`,
        sql`CASE WHEN ${posts.language} = ${article.language} THEN 1 ELSE 0 END DESC`, desc(posts.publishedAt), asc(posts.id)).limit(3),
    article.seriesId ? [] : db.select(mini).from(posts).where(and(publicPost, eq(posts.language, article.language),
      lt(posts.publishedAt, new Date(article.publishedAt!)))).orderBy(desc(posts.publishedAt)).limit(1),
    article.seriesId ? [] : db.select(mini).from(posts).where(and(publicPost, eq(posts.language, article.language),
      gt(posts.publishedAt, new Date(article.publishedAt!)))).orderBy(asc(posts.publishedAt)).limit(1),
  ]);
  const at = sequence.findIndex((item) => item.permalink === article.permalink);
  return { translations, previous: sequence[at - 1] ?? earlier[0], next: at >= 0 ? sequence[at + 1] : later[0], related };
}

export function articleCover(row: { coverPath: string | null; coverAlt: string | null; width: number | null; height: number | null }) {
  const url = row.coverPath ? mediaUrl(row.coverPath) : undefined;
  return url ? { url, alt: row.coverAlt ?? "", width: row.width, height: row.height } : undefined;
}

export async function sitemapItems() {
  const db = getDb();
  const [articles, groups, labels, sequences] = await Promise.all([
    db.select({ permalink: posts.permalink, updatedAt: posts.updatedAt }).from(posts).where(and(publicPost, eq(posts.noindex, false))),
    db.select({ slug: categories.slug }).from(categories),
    db.select({ slug: tags.slug }).from(tags),
    db.select({ slug: series.slug }).from(series),
  ]);
  return [{ url: siteUrl("/") }, { url: siteUrl("/articles") }, { url: siteUrl("/lang/en") }, ...articles.map((item) => ({
    url: siteUrl("/p/" + item.permalink), lastModified: item.updatedAt,
  })), ...[["category", groups], ["tag", labels], ["series", sequences]].flatMap(([kind, rows]) =>
    (rows as { slug: string }[]).map(({ slug }) => ({ url: siteUrl("/" + kind + "/" + slug) })))];
}

export async function publicRedirect(previous: string) {
  const [target] = await getDb().select({ permalink: posts.permalink }).from(postRedirects)
    .innerJoin(posts, eq(postRedirects.postId, posts.id))
    .where(and(eq(postRedirects.oldPermalink, previous), publicPost));
  return target?.permalink;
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
