import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import sharp from "sharp";
import type { z } from "zod";
import { profilePhotoMaxBytes, type profileArticleQuery, type profileInput } from "../../lib/auth-input";
import { getDb } from "../../db/client";
import { categories, posts, schedulerTasks, sessions, users } from "../../db/schema";
import { checkPassword, hashPassword } from "../auth/crypto";
import { AuthError, conflict } from "../auth/errors";
import { requireSession } from "../auth/session";
import { completeTotp, newRecoveryCodes, invalidCredentials, startChallenge, validTotpStep } from "./authentication";
import { audit, invalidateLinks, revokeAccess, securityTransaction, type RequestDetails } from "./security";
import { readAuthPolicy, requiresAuthenticator } from "./auth-policy";
import { limitKey, reserveAttempt } from "./rate-limit";

export async function profileDetails(id: string) {
  const [profile] = await getDb().select({
    bio: users.bio, linkedin: users.linkedin, socialUrl: users.socialUrl, skills: users.skills,
    phone: users.phone, instagram: users.instagram, twitter: users.twitter, website: users.website,
    avatarUrl: users.avatarUrl, hasPassword: sql<boolean>`${users.passwordHash} is not null`, createdAt: users.createdAt,
  }).from(users).where(eq(users.id, id));
  return profile;
}

const articlePageSize = 10;

export async function profileArticles(authorId: string, { status, page }: z.infer<typeof profileArticleQuery>) {
  const db = getDb();
  const schedulerDate = sql`(select min(${schedulerTasks.dueAt}) from ${schedulerTasks}
    where ${schedulerTasks.postId} = ${posts.id} and ${schedulerTasks.target} = 'publish'
    and ${schedulerTasks.status} in ('queued', 'running'))`;
  const classified = db.select({
    id: posts.id, title: posts.title, permalink: posts.permalink, category: categories.name,
    status: sql<string>`case when ${posts.status} = 'draft' and ${schedulerDate} is not null
      then 'scheduled' else ${posts.status} end`.as("profile_status"),
    date: sql<Date>`case when ${posts.status} = 'draft' then coalesce(${schedulerDate}, ${posts.updatedAt})
      when ${posts.status} in ('published', 'scheduled') then ${posts.publishedAt}
      else ${posts.updatedAt} end`.mapWith(posts.updatedAt).as("profile_date"),
  }).from(posts).leftJoin(categories, eq(categories.id, posts.categoryId))
    .where(and(eq(posts.authorId, authorId), isNull(posts.deletedAt))).as("profile_posts");
  const [groups, rows] = await Promise.all([
    db.select({ status: classified.status, total: count() }).from(classified).groupBy(classified.status),
    db.select().from(classified).where(eq(classified.status, status)).orderBy(desc(classified.date), classified.id)
      .limit(articlePageSize).offset((page - 1) * articlePageSize),
  ]);
  const counts = Object.fromEntries(groups.map(({ status, total }) => [status, total]));
  return { counts, rows, pages: Math.ceil((counts[status] ?? 0) / articlePageSize) };
}

async function processPhoto(photo: string) {
  try {
    const bytes = Buffer.from(photo, "base64");
    if (bytes.length > profilePhotoMaxBytes) throw new Error("File too large");
    const image = sharp(bytes, { limitInputPixels: 16_000_000 });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp", "gif", "heif"].includes(format)) throw new Error("Unsupported image");
    const webp = await image.rotate().resize(256, 256, { fit: "cover", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    return "data:image/webp;base64," + webp.toString("base64");
  } catch {
    throw new AuthError(422, { error: "INVALID_PROFILE_PHOTO" });
  }
}

export async function mutateProfile(token: string | undefined, data: z.infer<typeof profileInput>, details: RequestDetails) {
  const actor = await requireSession(token);
  if (data.action === "confirm-2fa") {
    return completeTotp(data.challenge, data.code, token, details, true);
  }
  if (["password", "start-2fa", "disable-2fa", "recovery-codes"].includes(data.action) &&
      !await reserveAttempt(limitKey("profile", actor.id))) throw invalidCredentials();
  const photo = data.action === "update" && data.photo ? await processPhoto(data.photo) : undefined;
  return securityTransaction(async (tx) => {
    await requireSession(token, tx);
    const [user] = await tx.select().from(users).where(eq(users.id, actor.id));
    if (data.action === "password" || data.action === "start-2fa" || data.action === "disable-2fa") {
      if (user.passwordHash) {
        if (!data.currentPassword || !await checkPassword(user.passwordHash, data.currentPassword)) throw invalidCredentials();
      } else {
        const [fresh] = await tx.select({ id: sessions.id }).from(sessions)
          .where(and(eq(sessions.id, actor.sessionId), gt(sessions.createdAt, sql`now() - interval '10 minutes'`)));
        if (!fresh) throw invalidCredentials();
      }
    }

    switch (data.action) {
      case "update":
        await tx.update(users).set({
          name: data.name, bio: data.bio === undefined ? undefined : data.bio || null,
          linkedin: data.linkedin === undefined ? undefined : data.linkedin || null,
          socialUrl: data.socialUrl === undefined ? undefined : data.socialUrl || null,
          phone: data.phone === undefined ? undefined : data.phone || null,
          instagram: data.instagram === undefined ? undefined : data.instagram || null,
          twitter: data.twitter === undefined ? undefined : data.twitter || null,
          website: data.website === undefined ? undefined : data.website || null,
          skills: data.skills,
          avatarUrl: photo ?? (data.avatarUrl === undefined ? undefined : data.avatarUrl || null),
        }).where(eq(users.id, actor.id));
        break;
      case "revoke-session":
        await tx.delete(sessions).where(and(eq(sessions.userId, actor.id), eq(sessions.publicId, data.id)));
        break;
      case "password":
        await tx.update(users).set({ passwordHash: await hashPassword(data.password) }).where(eq(users.id, actor.id));
        await invalidateLinks(tx, actor.id);
        await revokeAccess(tx, actor.id);
        break;
      case "start-2fa":
        if (user.totpEnabled) throw conflict("TOTP_ALREADY_ENABLED");
        return startChallenge(tx, user, "profile_enroll", actor.sessionId);
      case "recovery-codes": {
        const step = user.totpSecret ? validTotpStep(user, user.totpSecret, data.code, false) : undefined;
        if (!user.totpEnabled || step === undefined) throw invalidCredentials();
        await tx.update(users).set({ totpLastStep: step }).where(eq(users.id, user.id));
        await audit(tx, "profile.recovery-codes", details, actor.id);
        return { recoveryCodes: await newRecoveryCodes(tx, actor.id) };
      }
      case "disable-2fa":
        if (await requiresAuthenticator(tx, user, (await readAuthPolicy(tx)).policy)) throw conflict("TOTP_REQUIRED");
        if (!user.totpSecret || await validTotpStep(user, user.totpSecret, data.code, false) === undefined) {
          throw invalidCredentials();
        }
        await tx.update(users).set({ totpEnabled: false, totpSecret: null, totpLastStep: null, recoveryHashes: [] }).where(eq(users.id, actor.id));
        await revokeAccess(tx, actor.id);
        break;
    }
    await audit(tx, `profile.${data.action}`, details, actor.id);
    return { ok: true, logout: ["password", "disable-2fa"].includes(data.action) ||
      (data.action === "revoke-session" && actor.publicId === data.id) };
  });
}
