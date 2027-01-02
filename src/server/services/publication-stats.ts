import { and, asc, count, countDistinct, desc, eq, gt, ilike, isNotNull, isNull, or, sql, exists, notInArray, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { z } from "zod";
import { jakartaDay } from "@/lib/public-engagement";
import { calendarStart, precedingRange, rangeLength, resolutionFor, shiftDay, statsRanges, type DateRange } from "@/lib/stats-range";
import type { status } from "@/lib/article-input";
import type { statsFilter } from "@/lib/stats-input";
import { articleHourlyViews, articleVisits, categories, posts } from "@/db/schema";
import { PAGE_SIZE, paginate } from "@/lib/pagination";
import { hasPermission, type Actor } from "../auth/session";

type Filter = z.infer<typeof statsFilter>;
type Day = SQL<string> | typeof articleVisits.day | typeof articleHourlyViews.day;
const activityAt = sql<Date>`case when ${posts.status} = 'draft' then ${posts.createdAt} else coalesce(${posts.publishedAt}, ${posts.createdAt}) end`;
const date = sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`;
const sumViews = sql<number>`coalesce(sum(${articleVisits.views}), 0)`.mapWith(Number);

function period(day: Day, year?: string, month?: string) {
  return and(year ? sql`${day} between ${year + "-01-01"} and ${year + "-12-31"}` : undefined,
    month ? sql`substring(${day}, 6, 2) = ${month}` : undefined);
}

function bucket(day: Day, slice?: string) {
  return !slice ? undefined : slice.length === 2 ? period(day, undefined, slice)
    : slice.length === 4 ? period(day, slice) : sql`${day} = ${slice}`;
}

function dateRange(day: Day, from?: string, to?: string) {
  return and(from ? sql`${day} >= ${from}` : undefined, to ? sql`${day} <= ${to}` : undefined);
}

function categoryCondition(category?: string) {
  if (!category) return undefined;
  return category === "uncategorized" ? isNull(posts.categoryId) : eq(posts.categoryId, category);
}

function statsQueries(actor: Actor, filter: Filter) {
  const db = getDb();
  const visible = and(isNull(posts.deletedAt), hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id));
  const scopedPosts = and(visible, filter.status ? eq(posts.status, filter.status) : undefined, categoryCondition(filter.category));
  const publications = and(scopedPosts, eq(posts.status, "published"));
  const postPeriod = and(period(date, filter.year, filter.month), dateRange(date, filter.from, filter.to));
  const visitScope = and(scopedPosts, period(articleVisits.day, filter.year, filter.month), dateRange(articleVisits.day, filter.from, filter.to));
  const visits = db.select({ postId: articleVisits.postId, views: sumViews.as("views"),
    readers: countDistinct(articleVisits.reader).as("readers"),
  }).from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId))
    .where(and(visitScope, bucket(articleVisits.day, filter.bucket))).groupBy(articleVisits.postId).as("visits");
  const query = filter.q && "%" + filter.q.replace(/[\\%_]/g, "\\$&") + "%";
  const [weekday, hour] = filter.hour?.split("-").map(Number) ?? [];
  const categoriesInDetail = filter.detailCategory?.replace(/^other:/, "").split(",").filter(value => z.uuid().safeParse(value).success) ?? [];
  const detailCategory = filter.detailCategory === "uncategorized" ? isNull(posts.categoryId)
    : filter.detailCategory?.startsWith("other:") && categoriesInDetail.length
      ? filter.detailCategory.split(",").some(value => value.replace(/^other:/, "") === "uncategorized")
        ? and(isNotNull(posts.categoryId), notInArray(posts.categoryId, categoriesInDetail))
        : or(isNull(posts.categoryId), notInArray(posts.categoryId, categoriesInDetail))
    : categoriesInDetail.length === 1 ? eq(posts.categoryId, categoriesInDetail[0]) : undefined;
  const detailWhere = and(scopedPosts, detailCategory,
    filter.article ? eq(posts.id, filter.article) : undefined,
    filter.detailStatus ? eq(posts.status, filter.detailStatus) : undefined,
    filter.hour ? exists(db.select({ postId: articleHourlyViews.postId }).from(articleHourlyViews)
      .where(and(eq(articleHourlyViews.postId, posts.id), dateRange(articleHourlyViews.day, filter.from, filter.to),
        period(sql<string>`${articleHourlyViews.day}::text`, filter.year, filter.month), eq(articleHourlyViews.hour, hour),
        sql`extract(isodow from ${articleHourlyViews.day}) = ${weekday}`))) : undefined,
    filter.bucket ? isNotNull(visits.postId) : filter.publishedIn ? and(publications, postPeriod, bucket(date, filter.publishedIn))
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
  return { db, visible, scopedPosts, publications, postPeriod, visitScope, visits, detailWhere, detailRows, views };
}

export async function publicationStats(actor: Actor, filter: Filter) {
  const { db, visible, scopedPosts, publications, postPeriod, visitScope, visits, detailWhere, detailRows, views } = statsQueries(actor, filter);
  const metric = filter.metric ?? "views";
  const category = sql<string>`coalesce(${categories.name}, 'Tanpa kategori')`;
  const readerPeriod = filter.year ? sql<string>`substring(${articleVisits.day}, 6, 2)`
    : sql<string>`left(${articleVisits.day}, 4)`;
  const hourlyDay = z.iso.date().safeParse(filter.bucket).data;
  const dayInPeriod = hourlyDay && (!filter.year || hourlyDay.startsWith(filter.year + "-")) &&
    (!filter.month || hourlyDay.slice(5, 7) === filter.month);
  const [details, activity, trend, [totals], visitYears, postYears, composition, periodReaders, hourlyViews] = await Promise.all([
    db.select({ count: count(), maxViews: sql<number>`coalesce(max(${views}), 0)`.mapWith(Number) }).from(posts)
      .leftJoin(categories, eq(posts.categoryId, categories.id)).leftJoin(visits, eq(visits.postId, posts.id)).where(detailWhere),
    db.select({ day: date, count: count() }).from(posts).where(and(publications, postPeriod)).groupBy(date).orderBy(date),
    db.select({ day: articleVisits.day, count: metric === "readers" ? countDistinct(articleVisits.reader) : sumViews,
      views: sumViews }).from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope).groupBy(articleVisits.day),
    db.select({ readers: countDistinct(articleVisits.reader), views: sumViews }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope),
    db.selectDistinct({ year: sql<string>`left(${articleVisits.day}, 4)` }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visible),
    db.selectDistinct({ year: sql<string>`left(${date}, 4)` }).from(posts).where(visible),
    metric === "posts" ? db.select({ category, count: count() }).from(posts)
      .leftJoin(categories, eq(posts.categoryId, categories.id)).where(and(publications, postPeriod)).groupBy(category)
      : db.select({ category, count: metric === "readers" ? countDistinct(articleVisits.reader) : sumViews })
        .from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId))
        .leftJoin(categories, eq(posts.categoryId, categories.id)).where(visitScope).groupBy(category),
    metric === "readers" && !(filter.year && filter.month) ?
      db.select({ key: readerPeriod, count: countDistinct(articleVisits.reader) }).from(articleVisits)
        .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visitScope).groupBy(readerPeriod) : [],
    dayInPeriod ? db.select({
      hour: articleHourlyViews.hour,
      views: sql<number>`sum(${articleHourlyViews.views})`.mapWith(Number),
    }).from(articleHourlyViews).innerJoin(posts, eq(posts.id, articleHourlyViews.postId))
      .where(and(scopedPosts, eq(articleHourlyViews.day, hourlyDay)))
      .groupBy(articleHourlyViews.hour).orderBy(articleHourlyViews.hour) : null,
  ]);
  const { current } = paginate(details[0].count, filter.page);
  const rows = await detailRows().limit(PAGE_SIZE).offset((current - 1) * PAGE_SIZE);
  return { rows, activity, trend, ...totals, years: [...visitYears, ...postYears].map(({ year }) => year), composition, periodReaders, hourlyViews,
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


export async function publicationDetail(actor: Actor, filter: Filter, limit: number, offset: number) {
  const { db, visits, detailWhere, detailRows, views } = statsQueries(actor, filter);
  const [summary, rows] = await Promise.all([
    db.select({ total: count(), maxViews: sql<number>`coalesce(max(${views}), 0)`.mapWith(Number) }).from(posts)
      .leftJoin(categories, eq(posts.categoryId, categories.id)).leftJoin(visits, eq(visits.postId, posts.id)).where(detailWhere),
    detailRows().limit(limit).offset(Math.min(offset, 2_147_483_647)),
  ]);
  return { ...summary[0], rows };
}

export async function publicationReport(actor: Actor, filter: Filter, today: string) {
  const { db, visible, scopedPosts, publications, postPeriod, visitScope, visits, views } = statsQueries(actor, {
    ...filter, bucket: undefined, publishedIn: undefined,
  });
  const minVisit = sql<string | null>`min(${articleVisits.day})::text`;
  const minPost = sql<string | null>`min(${date})`;
  const [visitCoverage, postCoverage, categoryOptions] = await Promise.all([
    db.select({ since: minVisit }).from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(visible),
    db.select({ since: minPost }).from(posts).where(and(visible, eq(posts.status, "published"))),
    db.selectDistinct({ id: categories.id, name: categories.name }).from(posts)
      .innerJoin(categories, eq(posts.categoryId, categories.id)).where(visible).orderBy(categories.name),
  ]);
  const visitsSince = visitCoverage[0].since;
  const postsSince = postCoverage[0].since;
  const [first] = [visitsSince, postsSince].filter((day): day is string => Boolean(day)).sort();
  const actual = { from: filter.from ?? first ?? today, to: filter.to ?? today };
  if (actual.from > actual.to) actual.from = actual.to;
  const previous = precedingRange(actual);
  const resolution = resolutionFor(actual);
  const showComparison = Boolean(filter.from && filter.to);
  const periodScope = (range: DateRange | undefined) => range ? dateRange(articleVisits.day, range.from, range.to) : visitScope;
  const visitTotals = (range?: DateRange) => db.select({ views: sumViews, readers: countDistinct(articleVisits.reader) })
    .from(articleVisits).innerJoin(posts, eq(posts.id, articleVisits.postId)).where(and(scopedPosts, periodScope(range)));
  const publishedTotal = (range?: DateRange) => db.select({ published: count() }).from(posts)
    .where(and(publications, range ? dateRange(date, range.from, range.to) : postPeriod));
  function trafficBuckets(range: DateRange, comparison: boolean) {
    const day = articleVisits.day;
    const key = resolution === "month" ? sql<string>`left(${day}, 7)`
      : resolution === "week" ? sql<string>`floor((${day}::date - ${range.from}::date) / 7.0)::text`
      : sql<string>`${day}::text`;
    return db.select({ key, views: sumViews, readers: countDistinct(articleVisits.reader) }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(and(scopedPosts, dateRange(day, range.from, range.to),
        comparison ? undefined : visitScope)).groupBy(sql`1`);
  }
  const postDays = (range: DateRange, comparison: boolean) => db.select({ day: date, count: count() }).from(posts)
    .where(and(publications, dateRange(date, range.from, range.to), comparison ? undefined : postPeriod)).groupBy(date);
  const calendar = { from: calendarStart(actual.to), to: actual.to };
  const hourlyDay = articleHourlyViews.day;
  const weekday = sql<number>`extract(isodow from ${hourlyDay})`.mapWith(Number);
  const hour = articleHourlyViews.hour;
  const optional = <T>(query: PromiseLike<T>) => Promise.resolve(query).catch(() => null);
  const [
    traffic, publishing, earlierTraffic, earlierPublishing, activeTraffic, priorTraffic,
    activePosts, priorPosts, calendarViews, calendarPosts, popular, shares, statuses, hourly,
  ] = await Promise.all([
    optional(visitTotals()), optional(publishedTotal()), showComparison ? optional(visitTotals(previous)) : null,
    showComparison ? optional(publishedTotal(previous)) : null,
    optional(trafficBuckets(actual, false)), showComparison ? optional(trafficBuckets(previous, true)) : null,
    optional(postDays(actual, false)), showComparison ? optional(postDays(previous, true)) : null,
    optional(db.select({ day: articleVisits.day, count: sumViews }).from(articleVisits)
      .innerJoin(posts, eq(posts.id, articleVisits.postId)).where(and(visitScope, dateRange(articleVisits.day, calendar.from, calendar.to)))
      .groupBy(articleVisits.day)),
    optional(postDays(calendar, false)),
    optional(db.select({ id: posts.id, label: posts.title, count: views }).from(posts)
      .innerJoin(visits, eq(visits.postId, posts.id)).where(scopedPosts).orderBy(desc(views), asc(posts.id)).limit(10)),
    optional(db.select({ id: posts.categoryId, label: categories.name, count: sql<number>`sum(${views})`.mapWith(Number) })
      .from(posts).innerJoin(visits, eq(visits.postId, posts.id)).leftJoin(categories, eq(posts.categoryId, categories.id))
      .where(scopedPosts).groupBy(posts.categoryId, categories.name)
      .orderBy(desc(sql`sum(${views})`), asc(posts.categoryId))),
    optional(db.select({ id: posts.status, count: count() }).from(posts)
      .leftJoin(visits, eq(visits.postId, posts.id)).where(and(scopedPosts, or(postPeriod ?? sql`true`, isNotNull(visits.postId))))
      .groupBy(posts.status)),
    Promise.all([
      db.select({ since: sql<string | null>`min(${hourlyDay})::text` }).from(articleHourlyViews)
        .innerJoin(posts, eq(posts.id, articleHourlyViews.postId)).where(visible),
      db.select({ weekday, hour, count: sql<number>`sum(${articleHourlyViews.views})`.mapWith(Number) }).from(articleHourlyViews)
        .innerJoin(posts, eq(posts.id, articleHourlyViews.postId))
        .where(and(scopedPosts, dateRange(hourlyDay, filter.from, filter.to), period(sql<string>`${hourlyDay}::text`, filter.year, filter.month)))
        .groupBy(weekday, hour),
    ]).then(([coverage, rows]) => ({ since: coverage[0].since, rows })).catch(() => null),
  ]);

  function trendData(range: DateRange, trafficRows: NonNullable<typeof activeTraffic>, publicationsByDay: NonNullable<typeof activePosts>) {
    const indexed = new Map(trafficRows.map(row => [row.key, row]));
    const publications = new Map(publicationsByDay.map(row => [row.day, row.count]));
    return statsRanges(range, resolution).map((slice, index) => {
      const key = resolution === "month" ? slice.from.slice(0, 7) : resolution === "week" ? String(index) : slice.from;
      const bucket = indexed.get(key);
      let published = 0;
      for (let day = slice.from; day <= slice.to; day = shiftDay(day, 1)) published += publications.get(day) ?? 0;
      return { ...slice, views: bucket?.views ?? 0, readers: bucket?.readers ?? 0, published };
    });
  }
  const completeTraffic = Boolean(earlierTraffic && priorTraffic && visitsSince && visitsSince <= previous.from && actual.to <= today);
  const completePosts = Boolean(earlierPublishing && priorPosts && postsSince && postsSince <= previous.from && actual.to <= today);
  const current = { views: traffic?.[0].views ?? null, readers: traffic?.[0].readers ?? null, published: publishing?.[0].published ?? null };
  const prior = {
    views: completeTraffic ? earlierTraffic?.[0].views ?? null : null,
    readers: completeTraffic ? earlierTraffic?.[0].readers ?? null : null,
    published: completePosts ? earlierPublishing?.[0].published ?? null : null,
  };
  return { current, prior, actual, calendar, visitsSince, postsSince, categoryOptions, calendarViews, calendarPosts,
    popular, shares, statuses, hourly, resolution,
    trendUnavailable: { views: !activeTraffic, readers: !activeTraffic, published: !activePosts },
    trendHasRows: { views: Boolean(activeTraffic?.length), readers: Boolean(activeTraffic?.length), published: Boolean(activePosts?.length) },
    trend: trendData(actual, activeTraffic ?? [], activePosts ?? []),
    previous: completeTraffic || completePosts ? trendData(previous, priorTraffic ?? [], priorPosts ?? []) : [],
  };
}

export function resolveStatsFilter(filter: Filter, today = jakartaDay(new Date())): Filter {
  if (filter.range === "custom") {
    if (filter.from && filter.to && filter.from >= "2000-01-01" && filter.from <= filter.to && filter.from <= today) {
      return { ...filter, to: filter.to > today ? today : filter.to };
    }
    return { ...filter, from: undefined, to: undefined, range: "all" };
  }
  if (filter.range === "all") return { ...filter, from: undefined, to: undefined, year: undefined, month: undefined };
  if (filter.range) {
    const from = filter.range === "month" ? today.slice(0, 7) + "-01"
      : filter.range === "year" ? today.slice(0, 4) + "-01-01" : shiftDay(today, 1 - Number(filter.range));
    return { ...filter, from, to: today, year: undefined, month: undefined };
  }
  if (filter.from && filter.to && filter.from >= "2000-01-01" && rangeLength({ from: filter.from, to: filter.to }) > 0) {
    return resolveStatsFilter({ ...filter, range: "custom" }, today);
  }
  if (filter.year) {
    const from = filter.year + "-" + (filter.month ?? "01") + "-01";
    const to = filter.month ? shiftDay(new Date(Date.UTC(Number(filter.year), Number(filter.month), 1)).toISOString().slice(0, 10), -1)
      : filter.year + "-12-31";
    return { ...filter, from, to: from <= today && to > today ? today : to };
  }
  return { ...filter, from: undefined, to: undefined };
}
