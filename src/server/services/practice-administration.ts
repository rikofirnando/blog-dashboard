import "server-only";
import type { z } from "zod";
import { practiceSettings } from "@/db/practice-schema";
import type { practiceAdminInput } from "@/lib/practice/schemas";
import { requireSession } from "@/server/auth/session";
import { forbidden } from "@/server/auth/errors";
import { audit, securityTransaction, type RequestDetails } from "./security";
import { clearWorkspaceData, lockPracticeData } from "./practice/workspace";

export async function managePractice(token: string | undefined, input: z.output<typeof practiceAdminInput>, details: RequestDetails) {
  await securityTransaction(async (tx) => {
    const actor = await requireSession(token, tx);
    if (!actor.isSuperAdmin) throw forbidden("settings:manage");
    await lockPracticeData(tx, true);
    if (input.intent === "reset") {
      await clearWorkspaceData(tx);
      await audit(tx, "practice.global_reset", details, actor.id, "practice", {}, "settings");
    } else {
      const { enabled, performanceEnabled } = input;
      const settings = { enabled, performanceEnabled };
      await tx.insert(practiceSettings).values(settings)
        .onConflictDoUpdate({ target: practiceSettings.id, set: settings });
      await audit(tx, "practice.settings_updated", details, actor.id, "practice", settings, "settings");
    }
  });
}
