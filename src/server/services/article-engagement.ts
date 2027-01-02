import { and, count, eq, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { articleHourlyViews, articleReactions, articleVisits, posts } from "@/db/schema";
import { engagementInput, jakartaHour } from "@/lib/public-engagement";
import { privateDigest } from "../auth/crypto";
import { AuthError } from "../auth/errors";
import { publicPost } from "./public-blog";
import { publicIdentity } from "./public-visitor";
import { limitKey, reserveAttempt } from "./rate-limit";

export async function recordEngagement(request: Request, session: string, data: z.infer<typeof engagementInput>) {
  const visit = data.action === "view" ? jakartaHour(new Date()) : null;
  const { ipHash, device } = publicIdentity(request, data.fingerprint);
  const visitor = privateDigest(JSON.stringify([ipHash, device]));
  const action = data.action;
  if (!await reserveAttempt(limitKey("engagement-ip-" + action, ipHash), 60_000, action === "view" ? 120 : 60) ||
      !await reserveAttempt(limitKey("engagement-session-" + action, session), 60_000, action === "view" ? 30 : 15)) {
    throw new AuthError(429, { error: "RATE_LIMITED", retryAfter: 60 });
  }
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [post] = await tx.select({ id: posts.id }).from(posts).where(and(
      eq(posts.id, data.post), publicPost,
    )).for("share");
    if (!post) throw new AuthError(404, { error: "POST_NOT_FOUND" });
    if (visit) {
      await tx.insert(articleVisits).values({
        postId: post.id, reader: privateDigest(JSON.stringify([visitor, session])), day: visit.day,
      }).onConflictDoUpdate({
        target: [articleVisits.postId, articleVisits.day, articleVisits.reader],
        set: { views: sql`${articleVisits.views} + 1` },
      });
    }
    const sessionHash = privateDigest("article-reaction:" + session);
    const identity = and(eq(articleReactions.postId, post.id), or(eq(articleReactions.visitor, visitor), eq(articleReactions.session, sessionHash)));
    if (data.action === "react") {
      for (const key of [sessionHash, visitor].sort()) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${post.id + key}, 0))`);
      }
      if (data.reaction) {
        const matches = await tx.select({ visitor: articleReactions.visitor }).from(articleReactions).where(identity).orderBy(articleReactions.visitor).for("update");
        const canonical = matches.find((match) => match.visitor === visitor) ?? matches[0];
        if (matches.length > 1) await tx.delete(articleReactions).where(and(identity, sql`${articleReactions.visitor} <> ${canonical.visitor}`));
        if (canonical) {
          await tx.update(articleReactions).set({ reaction: data.reaction, session: sessionHash })
            .where(and(eq(articleReactions.postId, post.id), eq(articleReactions.visitor, canonical.visitor)));
        } else await tx.insert(articleReactions).values({ postId: post.id, visitor, session: sessionHash, reaction: data.reaction });
      } else await tx.delete(articleReactions).where(identity);
    }

    const [counts, [selected]] = await Promise.all([
      tx.select({ reaction: articleReactions.reaction, count: count() }).from(articleReactions)
        .where(eq(articleReactions.postId, post.id)).groupBy(articleReactions.reaction),
      tx.select({ reaction: articleReactions.reaction }).from(articleReactions)
        .where(identity).orderBy(sql`(${articleReactions.session} = ${sessionHash}) desc nulls last`).limit(1),
    ]);
    return { counts: Object.fromEntries(counts.map(({ reaction, count }) => [reaction, count])), selected: selected?.reaction ?? null };
  });

  if (visit) {
    // Keep existing daily totals independent of the optional hourly write.
    try {
      await db.insert(articleHourlyViews).values({ postId: data.post, ...visit }).onConflictDoUpdate({
        target: [articleHourlyViews.day, articleHourlyViews.hour, articleHourlyViews.postId],
        set: { views: sql`${articleHourlyViews.views} + 1` },
      });
    } catch {
      console.warn("Pencatatan tayangan per jam gagal.");
    }
  }
  return result;
}
