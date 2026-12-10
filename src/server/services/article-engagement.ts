import { and, count, eq, isNull, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { articleReactions, articleVisits, posts } from "@/db/schema";
import { engagementInput, jakartaDay } from "@/lib/public-engagement";
import { privateDigest } from "../auth/crypto";
import { AuthError } from "../auth/errors";
import { publicIdentity } from "./public-visitor";

export async function recordEngagement(request: Request, session: string, data: z.infer<typeof engagementInput>) {
  const { ipHash, device } = publicIdentity(request, data.fingerprint);
  const visitor = privateDigest(JSON.stringify([ipHash, device]));
  const db = getDb();
  return db.transaction(async (tx) => {
    const [post] = await tx.select({ id: posts.id }).from(posts).where(and(
      eq(posts.id, data.post), eq(posts.status, "published"), isNull(posts.deletedAt),
    )).for("share");
    if (!post) throw new AuthError(404, { error: "POST_NOT_FOUND" });
    if (data.action === "view") {
      await tx.insert(articleVisits).values({
        postId: post.id, reader: privateDigest(JSON.stringify([visitor, session])), day: jakartaDay(new Date()),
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
}
