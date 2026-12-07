import { taxonPaths, invalidatePublic } from "./public-invalidation";
import { and, asc, desc, eq, exists, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "../../db/client";
import { categories, posts, postTags, series, tags } from "../../db/schema";
import { itTaxonomy } from "../../lib/it-taxonomy";
import { taxonomyInput, type TaxonomyKind, type TaxonomySort } from "../../lib/article-input";
import { AuthError, conflict } from "../auth/errors";
import { hasPermission, requirePermission, type Actor } from "../auth/session";
import { taxonomySlug } from "./posts";
import { audit, securityTransaction, type Database, type RequestDetails, type Transaction } from "./security";

const tables = { categories, tags, series };
type Fields = Partial<z.infer<typeof taxonomyInput.categories> & z.infer<typeof taxonomyInput.series>>;
const missing = () => new AuthError(404, { error: "TAXONOMY_NOT_FOUND" });

function taxonomyList(kind: TaxonomyKind, search: string | undefined, sort: TaxonomySort) {
  const table = tables[kind];
  const label = kind === "series" ? series.title : tables[kind].name;
  const phrase = "%" + search + "%";
  const filter = search ? or(ilike(label, phrase), ilike(table.slug, phrase)) : undefined;
  const order = sort === "name-desc" ? desc(label) : sort === "slug" ? asc(table.slug) :
    sort === "position" && kind === "categories" ? asc(categories.sortOrder) : asc(label);
  return { table, label, filter, order };
}

export async function listTaxonomy(kind: TaxonomyKind, search: string | undefined, limit: number, sort: TaxonomySort = "name") {
  const { table, label, filter, order } = taxonomyList(kind, search, sort);
  return getDb().select().from(table).where(filter).orderBy(order, label, table.id).limit(limit);
}

export async function taxonomyWorkspace(actor: Actor, kind: TaxonomyKind, search: string, sort: TaxonomySort) {
  const db = getDb();
  const { table, label, filter, order } = taxonomyList(kind, search, sort);
  const attached = kind === "categories" ? eq(posts.categoryId, categories.id) : kind === "series"
    ? eq(posts.seriesId, series.id)
    : exists(db.select({ id: postTags.tagId }).from(postTags).where(and(eq(postTags.postId, posts.id), eq(postTags.tagId, tags.id))));
  return db.select({
    id: table.id, label, slug: table.slug,
    description: kind === "tags" ? sql<null>`null` : tables[kind].description,
    sortOrder: kind === "categories" ? categories.sortOrder : sql<null>`null`,
    articleCount: db.$count(posts, and(attached, isNull(posts.deletedAt),
      hasPermission(actor, "post:read") ? undefined : eq(posts.authorId, actor.id))),
  }).from(table).where(filter).orderBy(order, label, table.id);
}

export async function getTaxonomy(kind: TaxonomyKind, id: string) {
  const table = tables[kind];
  const [row] = await getDb().select().from(table).where(eq(table.id, id));
  if (!row) throw missing();
  return row;
}

function availability(kind: TaxonomyKind, slug?: string, name?: string, id?: string) {
  const table = tables[kind];
  const label = kind === "series" ? series.title : tables[kind].name;
  return and(id ? ne(table.id, id) : undefined, or(
    slug ? sql`lower(btrim(${table.slug})) = ${slug}` : undefined,
    name ? sql`lower(btrim(${label})) = lower(btrim(${name}))` : undefined,
  ));
}

async function assertAvailable(tx: Transaction, kind: TaxonomyKind, slug?: string, name?: string, id?: string) {
  if (!slug && !name) return;
  const table = tables[kind];
  const [existing] = await tx.select({ id: table.id }).from(table).where(availability(kind, slug, name, id)).limit(1);
  if (existing) throw conflict("TAXONOMY_DUPLICATE");
}

async function createMissingTag(tx: Transaction, slug: string) {
  const [existing] = await tx.select({ id: tags.id }).from(tags).where(availability("tags", slug, slug)).limit(1);
  if (existing) return false;
  await tx.insert(tags).values({ name: slug, slug }).onConflictDoNothing();
  return true;
}

export async function isTaxonomyEmpty(db: Database | Transaction = getDb()) {
  const [row] = await db.select({
    hasCategories: sql<boolean>`EXISTS (SELECT 1 FROM ${categories})`,
    hasTags: sql<boolean>`EXISTS (SELECT 1 FROM ${tags})`,
  }).from(sql`(VALUES (1)) AS source`);
  return !row.hasCategories && !row.hasTags;
}

export async function loadITTaxonomy(token: string | undefined, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("taxonomy:manage", token, tx);
    if (!await isTaxonomyEmpty(tx)) return { categoryCount: 0, tagCount: 0 };
    const paths: string[] = [];
    let categoryCount = 0;
    let tagCount = 0;
    for (const [name] of itTaxonomy) {
      const slug = taxonomySlug(name);
      const [existing] = await tx.select({ id: categories.id }).from(categories).where(availability("categories", slug, name)).limit(1);
      if (!existing) {
        await tx.insert(categories).values({ name, slug }).onConflictDoNothing();
        categoryCount++;
        paths.push(...taxonPaths("categories", slug));
      }
    }
    for (const tag of new Set(itTaxonomy.flatMap(([, values]) => [...values]))) {
      if (await createMissingTag(tx, tag)) {
        tagCount++;
        paths.push(...taxonPaths("tags", tag));
      }
    }
    if (paths.length) await invalidatePublic(tx, paths);
    await audit(tx, "taxonomy.it_preset", details, actor.id, null, { categoryCount, tagCount }, "taxonomy");
    return { categoryCount, tagCount };
  });
}

export async function createTaxonomy(token: string | undefined, kind: TaxonomyKind, data: Fields, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("taxonomy:manage", token, tx);
    const label = kind === "series" ? data.title! : data.name!;
    const slug = data.slug ?? taxonomySlug(label);
    await assertAvailable(tx, kind, slug, label);
    const row = kind === "categories"
      ? await tx.insert(categories).values({ name: label, slug, description: data.description, sortOrder: data.sortOrder }).returning()
      : kind === "tags"
        ? await tx.insert(tags).values({ name: label.toLowerCase(), slug }).returning()
        : await tx.insert(series).values({ title: label, slug, description: data.description }).returning();
    const paths = taxonPaths(kind, slug);
    if (kind === "categories" && await createMissingTag(tx, slug)) paths.push(...taxonPaths("tags", slug));
    await invalidatePublic(tx, paths);
    await audit(tx, "taxonomy.created", details, actor.id, row[0].id, { kind }, "taxonomy");
    return row[0];
  });
}

export async function updateTaxonomy(token: string | undefined, kind: TaxonomyKind, id: string, data: Fields, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("taxonomy:manage", token, tx);
    const table = tables[kind];
    const [existing] = await tx.select({ id: table.id, slug: table.slug }).from(table).where(eq(table.id, id));
    if (!existing) throw missing();
    if (!Object.keys(data).length) throw new AuthError(400, { error: "INVALID_INPUT" });
    await assertAvailable(tx, kind, data.slug, kind === "series" ? data.title : data.name, id);
    const row = kind === "categories"
      ? await tx.update(categories).set({ name: data.name, slug: data.slug, description: data.description, sortOrder: data.sortOrder })
        .where(eq(categories.id, id)).returning()
      : kind === "tags"
        ? await tx.update(tags).set({ name: data.name?.toLowerCase(), slug: data.slug }).where(eq(tags.id, id)).returning()
        : await tx.update(series).set({ title: data.title, slug: data.slug, description: data.description }).where(eq(series.id, id)).returning();
    await invalidatePublic(tx, [...taxonPaths(kind, existing.slug), ...taxonPaths(kind, row[0].slug)]);
    await audit(tx, "taxonomy.updated", details, actor.id, id, { kind }, "taxonomy");
    return row[0];
  });
}

export async function deleteTaxonomy(token: string | undefined, kind: TaxonomyKind, id: string, details: RequestDetails) {
  return securityTransaction(async (tx) => {
    const actor = await requirePermission("taxonomy:manage", token, tx);
    if (kind === "categories") {
      const [inUse] = await tx.select({ id: posts.id }).from(posts).where(and(eq(posts.categoryId, id),
        inArray(posts.status, ["published", "scheduled"]))).limit(1);
      if (inUse) throw conflict("CATEGORY_IN_USE");
    }
    if (kind === "series") await tx.update(posts).set({ seriesOrder: null }).where(eq(posts.seriesId, id));
    const table = tables[kind];
    const [deleted] = await tx.delete(table).where(eq(table.id, id)).returning({ id: table.id, slug: table.slug });
    if (!deleted) throw missing();
    await invalidatePublic(tx, taxonPaths(kind, deleted.slug));
    await audit(tx, "taxonomy.deleted", details, actor.id, id, { kind }, "taxonomy");
  });
}
