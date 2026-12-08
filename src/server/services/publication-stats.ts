import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { status as postStatus } from "@/lib/article-input";
import type { z } from "zod";
import { categories, posts } from "@/db/schema";
import { hasPermission, type Actor } from "../auth/session";

export async function publicationStats(actor: Actor) {
  const activityAt = sql<Date>`case when ${posts.status} = 'draft' then ${posts.createdAt} else ${posts.publishedAt} end`;
  const rows = await getDb().select({
    id: posts.id, title: posts.title, permalink: posts.permalink, status: sql<z.infer<typeof postStatus>>`${posts.status}`,
    category: categories.name, date: sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`,
    time: sql<string>`to_char(${activityAt} at time zone 'Asia/Jakarta', 'HH24:MI')`,
  }).from(posts).leftJoin(categories, eq(posts.categoryId, categories.id)).where(and(
    isNull(posts.deletedAt), inArray(posts.status, ["published", "scheduled", "draft"]),
    hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id),
  )).orderBy(desc(activityAt), posts.id);
  return rows.filter(({ date }) => !!date);
}
