import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { getDb } from "../../db/client";
import { auditLogs, authTokens, permissions, users } from "../../db/schema";

import { permissionCatalog } from "../../lib/permissions";

export async function bootstrapAdmin(db: ReturnType<typeof getDb>, email: string) {
  return db.transaction(async (tx) => {
    // Serialize first-admin checks even if invocations use different emails.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(18463, 2)`);
    await tx.insert(permissions).values(permissionCatalog.map(([code, description]) => ({ code, description })))
      .onConflictDoNothing({ target: permissions.code });

    const [existing] = await tx.select({
      id: users.id, email: users.email, passwordHash: users.passwordHash, isActive: users.isActive,
    }).from(users).where(eq(users.isSuperAdmin, true)).orderBy(users.createdAt, users.id).limit(1);

    let adminId: string;
    if (existing) {
      if (existing.email.toLowerCase() !== email || existing.passwordHash || !existing.isActive) return;
      const [pending] = await tx.select({ id: authTokens.tokenHash }).from(authTokens).where(and(
        eq(authTokens.userId, existing.id), eq(authTokens.purpose, "invite"),
        isNull(authTokens.usedAt), gt(authTokens.expiresAt, sql`now()`),
      )).limit(1);
      if (pending) return;
      adminId = existing.id;
    } else {
      const [admin] = await tx.insert(users).values({
        email, name: "Super Admin", isSuperAdmin: true,
      }).returning({ id: users.id });
      adminId = admin.id;
    }

    const token = randomBytes(32).toString("base64url");
    await tx.insert(authTokens).values({
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: adminId,
      purpose: "invite",
      expiresAt: sql`now() + interval '72 hours'`,
    });
    await tx.insert(auditLogs).values({ action: "user.bootstrap_invited", targetType: "user", targetId: adminId });
    return token;
  });
}
