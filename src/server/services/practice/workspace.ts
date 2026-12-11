import "server-only";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { practiceCartItems, practiceOrders, practiceProducts, practiceSeedInventory, practiceSettings, practiceWorkspaces } from "@/db/practice-schema";
import { PracticeError, unauthorized } from "./errors";

type Database = ReturnType<typeof getDb>;
export type PracticeTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function readPracticeSettings(db: Database | PracticeTransaction = getDb()) {
  const [settings] = await db.select({
    enabled: practiceSettings.enabled, performanceEnabled: practiceSettings.performanceEnabled,
  }).from(practiceSettings).where(eq(practiceSettings.id, 1));
  return settings ?? { enabled: true, performanceEnabled: true };
}

export async function ensurePracticeEnabled(db?: PracticeTransaction) {
  if (!(await readPracticeSettings(db)).enabled) {
    throw new PracticeError(404, "LAB_DISABLED", "Lab latihan sedang dinonaktifkan.");
  }
}

export async function lockPracticeData(tx: PracticeTransaction, exclusive = false) {
  await tx.execute(exclusive ? sql`select pg_advisory_xact_lock(18463, 70)` : sql`select pg_advisory_xact_lock_shared(18463, 70)`);
}

export async function inWorkspace<T>(workspaceId: number, action: (tx: PracticeTransaction) => Promise<T>) {
  return getDb().transaction(async (tx) => {
    await lockPracticeData(tx);
    await ensurePracticeEnabled(tx);
    const [workspace] = await tx.select({ id: practiceWorkspaces.id }).from(practiceWorkspaces)
      .where(and(eq(practiceWorkspaces.id, workspaceId), activeWorkspace())).for("update");
    if (!workspace) throw unauthorized();
    return action(tx);
  });
}

export const activeWorkspace = () => sql`(${isNull(practiceWorkspaces.expiresAt)} or ${gt(practiceWorkspaces.expiresAt, new Date())})`;

export async function clearWorkspaceData(tx: PracticeTransaction, workspaceId?: number) {
  await tx.delete(practiceOrders).where(workspaceId === undefined ? undefined : eq(practiceOrders.workspaceId, workspaceId));
  await tx.delete(practiceCartItems).where(workspaceId === undefined ? undefined : eq(practiceCartItems.workspaceId, workspaceId));
  await tx.delete(practiceSeedInventory).where(workspaceId === undefined ? undefined : eq(practiceSeedInventory.workspaceId, workspaceId));
  await tx.delete(practiceProducts).where(workspaceId === undefined
    ? isNotNull(practiceProducts.ownerWorkspaceId) : eq(practiceProducts.ownerWorkspaceId, workspaceId));
}

export async function resetWorkspace(workspaceId: number) {
  return inWorkspace(workspaceId, async (tx) => {
    await clearWorkspaceData(tx, workspaceId);
    return { reset: true };
  });
}
