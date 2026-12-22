import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { downloadItems, interviewQuestions } from "@/db/schema";
import { resourceInputs, type Kind, type Resource } from "@/lib/resources";
import { AuthError, conflict } from "../auth/errors";
import { requirePermission } from "../auth/session";
import { readMarkdownPage } from "../notion/parse";
import { renderArticle } from "../render/article";
import { audit, securityTransaction, type RequestDetails } from "./security";

const tables = { downloads: downloadItems, interviews: interviewQuestions };
const missing = () => new AuthError(404, { error: "NOT_FOUND" });

export async function renderResource(source: string) {
  if (!source.trim()) return "";
  const page = readMarkdownPage("resource.md", source, true);
  const doc = page.build({
    pages: new Map(),
    assets: new Map(),
    warn: () => {},
    failed: () => {
      throw new AuthError(400, { error: "INVALID_INPUT" });
    },
  });
  return (await renderArticle(doc)).contentHtml;
}

export async function listResources(kind: Kind, publishedOnly: boolean): Promise<Resource[]> {
  const table = tables[kind];
  return getDb()
    .select()
    .from(table)
    .where(publishedOnly ? eq(table.status, "published") : undefined)
    .orderBy(desc(table.isFeatured), asc(table.sortOrder), desc(table.createdAt), asc(table.id));
}

export async function resourceById(kind: Kind, id: string) {
  const table = tables[kind];
  const [item] = await getDb().select().from(table).where(eq(table.id, id));
  if (!item) throw missing();
  return item;
}

export async function changeResource(
  kind: Kind,
  token: string | undefined,
  details: RequestDetails,
  id: string | undefined,
  body?: unknown,
) {
  if (body && typeof body === "object") {
    const markdown = "fullAnswer" in body ? body.fullAnswer : "description" in body ? body.description : null;
    if (typeof markdown === "string") await renderResource(markdown);
  }
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("taxonomy:manage", token, tx);
    const table = tables[kind];
    const [previous] = id ? await tx.select().from(table).where(eq(table.id, id)).for("update") : [];
    if (id && !previous) throw missing();
    if (id && body === undefined) {
      await tx.delete(table).where(eq(table.id, id));
      await audit(tx, kind + ".deleted", details, actor.id, id, {}, kind);
      return;
    }
    const schema = resourceInputs[kind];
    if (!body || typeof body !== "object" || !Object.keys(body).length) throw new AuthError(400, { error: "INVALID_INPUT" });
    const existing = previous
      ? Object.fromEntries(Object.keys(schema.shape).map((key) => [key, Reflect.get(previous, key)]))
      : {};
    const result = schema.safeParse({ ...existing, ...body });
    if (!result.success) throw new AuthError(400, { error: "INVALID_INPUT" });
    const values = result.data;
    if ("title" in values && values.status === "published" && !values.githubUrl && !values.downloadUrl)
      throw new AuthError(400, { error: "INVALID_INPUT" });
    const now = new Date();
    const data = {
      ...values,
      updatedAt: now,
      publishedAt: values.status === "published" ? (previous?.publishedAt ?? now) : null,
    };
    const [row] = id
      ? await tx.update(table).set(data).where(eq(table.id, id)).returning()
      : "title" in data
        ? await tx.insert(downloadItems).values(data).returning()
        : await tx.insert(interviewQuestions).values(data).returning();
    await audit(tx, kind + (id ? ".updated" : ".created"), details, actor.id, row.id, { status: row.status }, kind);
    return row;
  }).catch((error: unknown) => {
    if (error instanceof Error && (error.cause as { code?: string })?.code === "23505") throw conflict("SLUG_EXISTS");
    throw error;
  });
}
