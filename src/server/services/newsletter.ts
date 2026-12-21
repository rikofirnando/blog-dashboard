import { createHmac } from "node:crypto";
import { and, asc, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { newsletterSubscribers as subscribers, posts } from "../../db/schema";
import { articlePath, blogBrand, siteUrl } from "../../lib/public-seo";
import { digest, newToken } from "../auth/crypto";
import { limitKey, reserveAttempt } from "./rate-limit";
import { sendEmail, smtpReady } from "./smtp";

const link = (action: "confirm" | "unsubscribe", token: string) =>
  siteUrl("/api/newsletter/" + action + "?token=" + token);

function unsubscribeToken(email: string, subscribedAt: Date) {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) return newToken();
  return createHmac("sha256", key).update("newsletter:unsubscribe:" + email + ":" + subscribedAt.toISOString()).digest("base64url");
}

async function sendConfirmation(email: string, token: string, unsubscribe: string) {
  const stop = link("unsubscribe", unsubscribe);
  try {
    await sendEmail(email, "Konfirmasi langganan " + blogBrand,
      "Konfirmasi alamat email kamu dalam 48 jam untuk menerima ringkasan artikel baru.\n\n" +
      link("confirm", token) + "\n\nJika kamu tidak mendaftar, abaikan pesan ini atau batalkan pendaftaran di " + stop,
      { "List-Unsubscribe": "<" + stop + ">" });
  } catch {
    await getDb().update(subscribers).set({ confirmTokenHash: null, updatedAt: new Date() })
      .where(eq(subscribers.confirmTokenHash, digest(token)));
    throw new Error("Newsletter confirmation failed");
  }
}

export async function subscribe(email: string, ipHash: string) {
  if (!await reserveAttempt(limitKey("newsletter-ip", ipHash), 900_000, 10) ||
      !await reserveAttempt(limitKey("newsletter-email", email), 3600_000, 3)) return "limited";

  const token = newToken();
  const ready = smtpReady();
  const now = new Date();
  const unsubscribe = unsubscribeToken(email, now);
  const values = {
    status: "pending" as const, subscribedAt: now, updatedAt: now,
    confirmTokenHash: ready ? digest(token) : null, unsubscribeTokenHash: ready ? digest(unsubscribe) : null,
    confirmedAt: null, unsubscribedAt: null, lastNotifiedAt: null,
  };
  const [row] = await getDb().insert(subscribers).values({ email, ...values })
    .onConflictDoUpdate({ target: subscribers.email, set: values, setWhere: and(
      sql`${subscribers.status} <> 'active'`,
      or(eq(subscribers.status, "unsubscribed"), isNull(subscribers.confirmTokenHash),
        lt(subscribers.updatedAt, sql`now() - interval '5 minutes'`)),
    ) }).returning({ id: subscribers.id });
  if (!row) {
    const [existing] = await getDb().select({ status: subscribers.status }).from(subscribers).where(eq(subscribers.email, email));
    return existing?.status === "active" ? "already_subscribed" : "limited";
  }
  if (!ready) return "pending_config";
  await sendConfirmation(email, token, unsubscribe);
  return "success";
}

export async function applyNewsletterLink(action: "confirm" | "unsubscribe", token: string) {
  const now = new Date();
  const confirm = action === "confirm";
  const result = await getDb().update(subscribers).set({
    confirmTokenHash: null, updatedAt: now,
    ...(confirm ? { status: "active" as const, confirmedAt: now } :
      { status: "unsubscribed" as const, unsubscribedAt: now, unsubscribeTokenHash: null }),
  }).where(confirm ? and(eq(subscribers.status, "pending"), eq(subscribers.confirmTokenHash, digest(token)),
    gt(subscribers.updatedAt, sql`now() - interval '48 hours'`)) : eq(subscribers.unsubscribeTokenHash, digest(token)));
  return result.rowCount === 1;
}

type Subscriber = typeof subscribers.$inferSelect;

async function activatePending(row: Subscriber) {
  const token = newToken();
  const unsubscribe = unsubscribeToken(row.email, row.subscribedAt);
  const claim = await getDb().update(subscribers).set({
    confirmTokenHash: digest(token), unsubscribeTokenHash: digest(unsubscribe), updatedAt: new Date(),
  }).where(and(eq(subscribers.id, row.id), eq(subscribers.status, "pending"), isNull(subscribers.confirmTokenHash),
    eq(subscribers.subscribedAt, row.subscribedAt)));
  if (claim.rowCount) await sendConfirmation(row.email, token, unsubscribe);
}

const due = or(isNull(subscribers.lastAttemptAt),
  sql`(${subscribers.lastAttemptAt} AT TIME ZONE 'Asia/Jakarta')::date < (now() AT TIME ZONE 'Asia/Jakarta')::date`);

async function sendDigest(row: Subscriber, cutoff: Date) {
  const since = row.lastNotifiedAt ?? row.confirmedAt;
  if (!since) return;
  const db = getDb();
  const articles = await db.select({ title: posts.title, permalink: posts.permalink }).from(posts)
    .where(and(eq(posts.status, "published"), isNull(posts.deletedAt), gt(posts.publishedAt, since), lte(posts.publishedAt, cutoff)))
    .orderBy(asc(posts.publishedAt));
  if (!articles.length) return;
  const token = unsubscribeToken(row.email, row.subscribedAt);
  // Reserve before SMTP. On ambiguous failures keep the day reserved and the delivery cursor unchanged.
  const claim = await db.update(subscribers).set({
    lastAttemptAt: new Date(), updatedAt: new Date(), unsubscribeTokenHash: digest(token),
  }).where(and(eq(subscribers.id, row.id), eq(subscribers.status, "active"), eq(subscribers.subscribedAt, row.subscribedAt), due));
  if (!claim.rowCount) return;
  const stop = link("unsubscribe", token);
  const lines = articles.map(article => article.title + "\n" + siteUrl(articlePath(article.permalink)));
  await sendEmail(row.email, "Artikel baru dari " + blogBrand, lines.join("\n\n") + "\n\nBerhenti berlangganan: " + stop,
    { "List-Unsubscribe": "<" + stop + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  await db.update(subscribers).set({ lastNotifiedAt: cutoff, updatedAt: new Date() })
    .where(and(eq(subscribers.id, row.id), eq(subscribers.unsubscribeTokenHash, digest(token))));
}

export async function runNewsletter() {
  if (!smtpReady()) return;
  const cutoff = new Date();
  const [latest] = await getDb().select({ date: posts.publishedAt }).from(posts)
    .where(and(eq(posts.status, "published"), isNull(posts.deletedAt), lte(posts.publishedAt, cutoff)))
    .orderBy(sql`${posts.publishedAt} desc`).limit(1);
  let cursor: string | undefined;
  let failed = false;
  for (;;) {
    const rows: Subscriber[] = await getDb().select().from(subscribers).where(and(
      cursor ? gt(subscribers.id, cursor) : undefined,
      or(and(eq(subscribers.status, "pending"), isNull(subscribers.confirmTokenHash)),
        and(eq(subscribers.status, "active"), due, latest?.date
          ? sql`coalesce(${subscribers.lastNotifiedAt}, ${subscribers.confirmedAt}) < ${latest.date.toISOString()}::timestamptz`
          : sql`false`)),
    )).orderBy(asc(subscribers.id)).limit(100);
    if (!rows.length) break;
    for (const row of rows) {
      cursor = row.id;
      try {
        if (row.status === "pending") await activatePending(row);
        else await sendDigest(row, cutoff);
      } catch { failed = true; }
    }
  }
  if (failed) console.error("Sebagian email newsletter gagal dikirim.");
}
