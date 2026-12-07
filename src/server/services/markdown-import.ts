import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { auditLogs, importJobs } from "../../db/schema";
import { markdownImportResult, type markdownImportInput, type MarkdownImportResult } from "../../lib/markdown-input";
import { AuthError } from "../auth/errors";
import { requirePermission } from "../auth/session";
import { readMarkdownPage } from "../notion/parse";
import { commitImportDrafts } from "./posts";
import { audit, securityTransaction, type RequestDetails } from "./security";

export async function importMarkdown(
  token: string | undefined, { batchId, files }: z.infer<typeof markdownImportInput>, details: RequestDetails,
): Promise<MarkdownImportResult> {
  const actor = await requirePermission("notion:import", token);
  const drafts = files.map(({ name, source }) => {
    try { return readMarkdownPage(name, source); }
    catch { return null; }
  });
  const result = await securityTransaction(async (tx) => {
    await requirePermission("notion:import", token, tx);
    const [previous] = await tx.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(
      eq(auditLogs.actorId, actor.id), eq(auditLogs.action, "markdown.import_completed"), eq(auditLogs.targetId, batchId),
    )).limit(1);
    if (previous) return markdownImportResult.parse(previous.metadata);

    if (drafts.some((draft) => !draft)) {
      const [failed] = await tx.select({ id: auditLogs.id }).from(auditLogs).where(and(
        eq(auditLogs.actorId, actor.id), eq(auditLogs.action, "markdown.import_failed"), eq(auditLogs.targetId, batchId),
      )).limit(1);
      if (!failed) {
        await tx.insert(importJobs).values({ userId: actor.id, source: "markdown", sourceFile: "",
          fileNames: files.map(({ name }) => name), status: "failed", finishedAt: new Date(),
          report: { created: [], failed: files.length, warnings: [], error: "MARKDOWN_INVALID" },
        });
        await audit(tx, "markdown.import_failed", details, actor.id, batchId, {}, "markdown-import");
      }
      return null;
    }
    const warnings: MarkdownImportResult["warnings"] = [];
    const warn = (file: string, message: string) => {
      if (warnings.length < 50) warnings.push({ file, message: message.slice(0, 500) });
    };
    const created = await commitImportDrafts(tx, actor.id, drafts.flatMap((draft) => draft ? [{
      ...draft,
      build: (pages) => draft.build({ pages, assets: new Map(), warn: (message) => warn(draft.file, message),
        failed: (file, message) => warn(draft.file, message + " " + file) }),
    }] : []), warn, "artikel-markdown");
    await tx.insert(importJobs).values({ userId: actor.id, source: "markdown", sourceFile: "",
      fileNames: files.map(({ name }) => name), status: "completed", progress: 100, finishedAt: new Date(),
      report: { created, warnings, failed: Math.max(0, files.length - created.length) },
    });
    await audit(tx, "markdown.import_completed", details, actor.id, batchId, { created, warnings }, "markdown-import");
    return { created, warnings };
  });
  if (!result) throw new AuthError(422, { error: "MARKDOWN_INVALID" });
  return result;
}
