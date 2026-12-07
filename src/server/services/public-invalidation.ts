import { eq, inArray } from "drizzle-orm";
import { categories, posts, postTags, series, tags } from "../../db/schema";
import { enqueue, jobNames } from "../../worker/queues";
import type { Transaction } from "./security";
import { bloggerArticlePath } from "../../lib/permalink";

const hub = ["/", "/articles", "/lang/en", "/rss.xml", "/rss.xml?lang=en", "/rss.xml?lang=id", "/atom.xml", "/sitemap.xml",
  "/api/public/posts", ...["", "&lang=id", "&lang=en"].flatMap((language) =>
    Array.from({ length: 10 }, (_, i) => "/api/public/posts?limit=" + (i + 1) + language)),
  "/api/public/posts?lang=id", "/api/public/posts?lang=en"];

export async function articlePaths(tx: Transaction, post: typeof posts.$inferSelect) {
  const paths = ["/p/" + post.permalink, bloggerArticlePath(post.permalink), "/og/" + post.permalink + ".png", "/api/public/comments?post=" + post.permalink];
  const [groups, labels, sequences] = await Promise.all([
    post.categoryId ? tx.select({ slug: categories.slug }).from(categories).where(eq(categories.id, post.categoryId)) : [],
    tx.select({ slug: tags.slug }).from(postTags).innerJoin(tags, eq(tags.id, postTags.tagId)).where(eq(postTags.postId, post.id)),
    post.seriesId ? tx.select({ slug: series.slug }).from(series).where(eq(series.id, post.seriesId)) : [],
  ]);
  for (const { slug } of groups) paths.push("/category/" + slug, "/category/" + slug + "/rss.xml");
  for (const { slug } of labels) paths.push("/tag/" + slug);
  for (const { slug } of sequences) paths.push("/series/" + slug);
  return paths;
}

export async function invalidatePublic(tx: Transaction, paths: string[], includeHub = true) {
  await enqueue(tx, jobNames.invalidate, { paths: [...new Set(includeHub ? [...hub, ...paths] : paths)] });
}

export async function invalidateComments(tx: Transaction, ids: string[]) {
  if (!ids.length) return;
  const articles = await tx.select({ permalink: posts.permalink }).from(posts).where(inArray(posts.id, [...new Set(ids)]));
  if (articles.length) await invalidatePublic(tx, articles.flatMap(({ permalink }) =>
    ["/p/" + permalink, "/api/public/comments?post=" + permalink]), false);
}


export function taxonPaths(kind: "categories" | "tags" | "series", slug: string) {
  if (kind === "categories") return ["/category/" + slug, "/category/" + slug + "/rss.xml"];
  return ["/" + (kind === "tags" ? "tag" : "series") + "/" + slug];
}
