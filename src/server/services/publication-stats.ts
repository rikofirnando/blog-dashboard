import { and, asc, count, countDistinct, desc, eq, gt, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { z } from "zod";
import type { status } from "@/lib/article-input";
import type { statsFilter } from "@/lib/stats-input";
import { articleVisits, categories, posts } from "@/db/schema";
import { PAGE_SIZE, paginate } from "@/lib/pagination";
import { hasPermission, type Actor } from "../auth/session";

type Filter = z.infer<typeof statsFilter>;
const activityAt = sql<Date>`case when ${posts.status} = 'draft' then ${posts.createdAt} else coalesce(${posts.publishedAt}, ${posts.createdAt}) end`;
const date = sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`;
const sumViews = sql<number>`coalesce(sum(${articleVisits.views}), 0)`.mapWith(Number);

function period(day: SQL<string> | typeof articleVisits.day, year?: string, month?: string) {
  return and(year ? sql`${day} between ${year + "-01-01"} and ${year + "-12-31"}` : undefined,
    month ? sql`substring(${day}, 6, 2) = ${month}` : undefined);
}

function bucket(day: SQL<string> | typeof articleVisits.day, slice?: string) {
  return !slice ? undefined : slice.length === 2 ? period(day, undefined, slice)
    : slice.length === 4 ? period(day, slice) : sql`${day} = ${slice}`;
}

function statsQueries(actor: Actor, filter: Filter) {
  const db = getDb();
  const visible = and(isNull(posts.deletedAt), hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id));
  const scopedPosts = and(visible, filter.status ? eq(posts.status, filter.status) : undefined);
  const postPeriod = period(date, filter.year, filter.month);
  const visitScope = and(scopedPosts, period(articleVisits.day, filter.year, filter.month));
  const visits = db.select({ postId: articleVisits.postId, views: sumViews.as("views"),
    readers: countDistinct(articleVisits.reader).as("readers"),
  }).from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId))
    .where(and(visitScope, bucket(articleVisits.day, filter.bucket))).groupBy(articleVisits.postId).as("visits");
  const query = filter.q && "%" + filter.q.replace(/[\\%_]/g, "\\$&") + "%";
  const detailWhere = and(scopedPosts,
    filter.bucket ? isNotNull(visits.postId) : filter.publishedIn ? and(postPeriod, bucket(date, filter.publishedIn))
      : or(postPeriod ?? sql`true`, isNotNull(visits.postId)),
    query ? or(ilike(posts.title, query), ilike(posts.permalink, query), ilike(categories.name, query)) : undefined);
  const views = sql<number>`coalesce(${visits.views}, 0)`.mapWith(Number);
  const readers = sql<number>`coalesce(${visits.readers}, 0)`.mapWith(Number);
  const order = filter.sort === "views" ? desc(views) : filter.sort === "views-asc" ? asc(views)
    : filter.sort === "readers" ? desc(readers) : filter.sort === "readers-asc" ? asc(readers)
    : filter.sort === "date-asc" ? asc(activityAt) : desc(activityAt);
  const detailRows = (extra?: SQL, paginateById = false) => db.select({
    id: posts.id, title: posts.title, permalink: posts.permalink, status: sql<z.infer<typeof status>>`${posts.status}`,
    category: categories.name, date, time: sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'HH24:MI')`,
    views, readers,
  }).from(posts).leftJoin(categories, eq(posts.categoryId, categories.id)).leftJoin(visits, eq(visits.postId, posts.id))
    .where(and(detailWhere, extra)).orderBy(...(paginateById ? [asc(posts.id)] : [order, asc(posts.id)]));
  return { db, visible, scopedPosts, postPeriod, visitScope, visits, detailWhere, detailRows, views };
}

export async function publicationStats(actor: Actor, filter: Filter) {
  const { db, visible, scopedPosts, postPeriod, visitScope, visits, detailWhere, detailRows, views } = statsQueries(actor, filter);
  const metric = filter.metric ?? "views";
  const category = sql<string>`coalesce(${categories.name}, 'Tanpa kategori')`;
  const readerPeriod = filter.year ? sql<string>`substring(${articleVisits.day}, 6, 2)`
    : sql<string>`left(${articleVisits.day}, 4)`;
  const [details, activity, trend, [totals], visitYears, postYears, composition, periodReaders] = await Promise.all([
    db.select({ count: count(), maxViews: sql<number>`coalesce(max(${views}), 0)`.mapWith(Number) }).from(posts)
      .leftJoin(categories, eq(posts.categoryId, categories.id)).leftJoin(visits, eq(visits.postId, posts.id)).where(detailWhere),
    db.select({ day: date, count: count() }).from(posts).where(and(scopedPosts, postPeriod)).groupBy(date).orderBy(date),
    db.select({ day: articleVisits.day, count: metric === "readers" ? countDistinct(articleVisits.reader) : sumViews,
      views: sumViews }).from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope).groupBy(articleVisits.day),
    db.select({ readers: countDistinct(articleVisits.reader), views: sumViews }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope),
    db.selectDistinct({ year: sql<string>`left(${articleVisits.day}, 4)` }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visible),
    db.selectDistinct({ year: sql<string>`left(${date}, 4)` }).from(posts).where(visible),
    metric === "posts" ? db.select({ category, count: count() }).from(posts)
      .leftJoin(categories, eq(posts.categoryId, categories.id)).where(and(scopedPosts, postPeriod)).groupBy(category)
      : db.select({ category, count: metric === "readers" ? countDistinct(articleVisits.reader) : sumViews })
        .from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId))
        .leftJoin(categories, eq(posts.categoryId, categories.id)).where(visitScope).groupBy(category),
    metric === "readers" && !(filter.year && filter.month) ?
      db.select({ key: readerPeriod, count: countDistinct(articleVisits.reader) }).from(articleVisits)
        .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope).groupBy(readerPeriod) : [],
  ]);
  const { current } = paginate(details[0].count, filter.page);
  const rows = await detailRows().limit(PAGE_SIZE).offset((current - 1) * PAGE_SIZE);
  return { rows, activity, trend, ...totals, years: [...visitYears, ...postYears].map(({ year }) => year), composition, periodReaders,
    total: details[0].count, maxViews: details[0].maxViews, page: current };
}

export async function* publicationCsvRows(actor: Actor, filter: Filter) {
  const { detailRows } = statsQueries(actor, filter);
  let cursor: string | undefined;
  const size = 200;
  for (;;) {
    const rows = await detailRows(cursor ? gt(posts.id, cursor) : undefined, true).limit(size);
    for (const row of rows) yield row;
    if (rows.length < size) return;
    cursor = rows.at(-1)!.id;
  }
}
