import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { expect, it, vi } from "vitest";
import { PATCH } from "../../app/api/admin/comments/route";
import { closePool, getDb } from "../../db/client";
import { commentLikes, comments, dashboardNotifications, posts, sessions, users } from "../../db/schema";
import { defaultCommentSettings } from "../../lib/comment-settings";
import { moderationInput } from "../../lib/public-input";
import { digest, newToken } from "../auth/crypto";
import { moderationTotals, replyableModerationIds } from "./comments";
import { stopJobClient } from "../../worker/queues";

it("requires exact HAPUS and strict bounded deletion payloads", () => {
  for (const confirmation of [undefined, "hapus", "Hapus", " HAPUS", "HAPUS "]) {
    expect(moderationInput.safeParse({ action: "delete_all", count: 2, confirmation }).success).toBe(false);
  }
  for (const data of [
    { action: "delete_all", count: -1, confirmation: "HAPUS" },
    { action: "delete_all", count: 1.5, confirmation: "HAPUS" },
    { action: "delete_all", count: 2, confirmation: "HAPUS", extra: true },
    { action: "delete", ids: [] }, { action: "delete", ids: ["invalid"] },
    { action: "delete", ids: Array(101).fill(crypto.randomUUID()) },
    { action: "delete", ids: [crypto.randomUUID()], extra: true },
  ]) expect(moderationInput.safeParse(data).success).toBe(false);
  expect(moderationInput.safeParse({ action: "delete_all", count: 0, confirmation: "HAPUS" }).success).toBe(true);
});

it("enforces RBAC/CSRF and permanently deletes comments, descendants and likes atomically", async () => {
  const container = await new PostgreSqlContainer("postgres:16-alpine").start();
  try {
    vi.stubEnv("DATABASE_URL", container.getConnectionUri());
    vi.stubEnv("APP_URL", "https://blog.test");
    vi.stubEnv("AUTH_SECRET", newToken());
    const db = getDb();
    await migrate(db, { migrationsFolder: "./drizzle" });
    const token = newToken();
    const patch = (payload: object, cookie = token, origin: string | null = "https://blog.test") => PATCH(new Request("https://blog.test/api/admin/comments", {
      method: "PATCH", headers: { ...(origin ? { Origin: origin } : {}), Cookie: "__Host-riko-session=" + cookie, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }), {});
    const [post] = await db.insert(posts).values({ title: "Comments fixture", permalink: "comments-fixture", contentJson: { type: "doc" }, contentHtml: "" }).returning();
    const [parent] = await db.insert(comments).values({ postId: post.id, authorName: "Parent", body: "Parent comment" }).returning();
    const [child] = await db.insert(comments).values({ postId: post.id, parentId: parent.id, authorName: "Child", body: "Reply" }).returning();
    await db.insert(commentLikes).values({ commentId: child.id, visitor: "fixture" });
    await db.insert(dashboardNotifications).values({ kind: "comment", postId: post.id, commentId: child.id, title: post.title });
    const all = { action: "delete_all", count: 2, confirmation: "HAPUS" };
    const bulk = { action: "delete", ids: [parent.id] };
    for (const data of [all, bulk]) expect((await patch(data, "")).status).toBe(401);
    const [user] = await db.insert(users).values({ name: "Reader", email: "comments@example.test", totpEnabled: true }).returning();
    await db.insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 3600000) });
    for (const data of [all, bulk]) expect((await patch(data)).status).toBe(403);
    const { eq } = await import("drizzle-orm");
    await db.update(comments).set({ status: "approved" }).where(eq(comments.id, child.id));
    expect(await replyableModerationIds([child.id], defaultCommentSettings)).toEqual(new Set());
    await db.update(comments).set({ status: "approved" }).where(eq(comments.id, parent.id));
    expect(await replyableModerationIds([child.id], defaultCommentSettings)).toEqual(new Set([child.id]));
    expect(await replyableModerationIds([child.id], { ...defaultCommentSettings, maxDepth: 1 })).toEqual(new Set());
    expect(await replyableModerationIds([child.id], { ...defaultCommentSettings, nestedReplies: false })).toEqual(new Set());
    await db.update(users).set({ isSuperAdmin: true }).where(eq(users.id, user.id));
    for (const data of [all, bulk]) {
      for (const origin of [null, "https://other.test"]) expect((await patch(data, token, origin)).status).toBe(403);
    }
    expect((await patch({ ...all, confirmation: "hapus" })).status).toBe(400);
    expect((await patch({ ...all, count: 3 })).status).toBe(409);
    expect(await db.$count(comments)).toBe(2);
    expect((await patch(bulk)).status).toBe(200);
    expect(await db.$count(comments)).toBe(0);
    expect(await db.$count(commentLikes)).toBe(0);
    expect((await db.select().from(dashboardNotifications))[0]).toMatchObject({ commentId: null, targetRef: child.id });
    await db.insert(comments).values(["pending", "approved", "spam"].map(status => ({ postId: post.id, authorName: "Reader", body: status, status })));
    expect((await patch({ ...all, count: 3 })).status).toBe(200);
    expect(await db.$count(comments)).toBe(0);
    expect(await moderationTotals()).toEqual([]);
  } finally {
    await stopJobClient();
    await closePool();
    await container.stop();
    vi.unstubAllEnvs();
  }
}, 120_000);
