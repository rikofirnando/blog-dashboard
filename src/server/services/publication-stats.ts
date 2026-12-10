import { and, countDistinct, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { z } from "zod";
import type { status } from "@/lib/article-input";
import type { statsFilter } from "@/lib/stats-input";
import { articleVisits, categories, posts } from "@/db/schema";
import { hasPermission, type Actor } from "../auth/session";

export async function publicationStats(actor: Actor, filter: z.infer<typeof statsFilter>) {
  const db = getDb();
  const activityAt = sql<Date>`case when ${posts.status} = 'draft' then ${posts.createdAt} else coalesce(${posts.publishedAt}, ${posts.createdAt}) end`;
  const visible = and(isNull(posts.deletedAt), hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id));
  const visitPeriod = and(
    filter.year ? sql`${articleVisits.day} between ${filter.year + "-01-01"} and ${filter.year + "-12-31"}` : undefined,
    filter.month ? sql`substring(${articleVisits.day}, 6, 2) = ${filter.month}` : undefined,
  );
  const visitScope = and(visible, visitPeriod, filter.status ? eq(posts.status, filter.status) : undefined);
  const sumViews = sql<number>`coalesce(sum(${articleVisits.views}), 0)`.mapWith(Number);
  const slice = filter.bucket;
  const selectedPeriod = !slice ? undefined : slice.length === 2
    ? sql`substring(${articleVisits.day}, 6, 2) = ${slice}` : slice.length === 4
      ? sql`${articleVisits.day} between ${slice + "-01-01"} and ${slice + "-12-31"}` : eq(articleVisits.day, slice);
  const groupedVisits = (period?: typeof selectedPeriod) =>
    db.select({ postId: articleVisits.postId, views: sumViews, readers: countDistinct(articleVisits.reader) })
      .from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(and(visitScope, period)).groupBy(articleVisits.postId);
  const [rows, totals, trend, [{ readers }], visitYears, selected] = await Promise.all([
    db.select({
      id: posts.id, title: posts.title, permalink: posts.permalink, status: sql<z.infer<typeof status>>`${posts.status}`,
      category: categories.name, date: sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`,
      time: sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'HH24:MI')`,
    }).from(posts).leftJoin(categories, eq(posts.categoryId, categories.id)).where(visible).orderBy(desc(activityAt), posts.id),
    groupedVisits(),
    db.select({ day: articleVisits.day, views: sumViews })
      .from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope).groupBy(articleVisits.day),
    db.select({ readers: countDistinct(articleVisits.reader) })
      .from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope),
    db.selectDistinct({ year: sql<string>`left(${articleVisits.day}, 4)` }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visible),
    selectedPeriod ? groupedVisits(selectedPeriod) : undefined,
  ]);
  const byId = new Map((selected ?? totals).map((entry) => [entry.postId, entry]));
  return {
    rows: rows.map((entry) => ({ ...entry, views: byId.get(entry.id)?.views ?? 0, readers: byId.get(entry.id)?.readers ?? 0 })),
    trend, readers, views: totals.reduce((total, row) => total + row.views, 0), visitYears: visitYears.map(({ year }) => year),
  };
}
