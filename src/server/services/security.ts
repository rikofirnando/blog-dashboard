import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../../db/client";
import { auditLogs, authChallenges, authTokens, sessions } from "../../db/schema";

export type Database = ReturnType<typeof getDb>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type RequestDetails = { ipHash: string; userAgent: string | null };

export async function securityTransaction<T>(action: (tx: Transaction) => Promise<T>) {
  return getDb().transaction(async (tx) => {
    // Shared with bootstrap. Serialize authorization changes and credential issuance.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(18463, 2)`);
    return action(tx);
  });
}

export async function audit(
  db: Database | Transaction, action: string, details: RequestDetails,
  actorId: string | null, targetId: string | null = actorId,
  metadata: Record<string, unknown> = {}, targetType = "user",
) {
  await db.insert(auditLogs).values({
    actorId, action, targetId, targetType: targetId ? targetType : null,
    ipHash: details.ipHash, metadata: { ...metadata, userAgent: details.userAgent },
  });
}

export async function revokeAccess(tx: Transaction, userId: string) {
  await tx.delete(authChallenges).where(eq(authChallenges.userId, userId));
  await tx.delete(sessions).where(eq(sessions.userId, userId));
}

export async function invalidateLinks(tx: Transaction, userId: string) {
  await tx.update(authTokens).set({ usedAt: sql`now()` })
    .where(and(eq(authTokens.userId, userId), isNull(authTokens.usedAt)));
}
