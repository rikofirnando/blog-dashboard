import "server-only";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { practiceProducts, practiceSeedInventory } from "@/db/practice-schema";
import { practiceDate, productLimit } from "@/lib/practice/rules";
import type { productQuery, productPatch, Product, ProductInput } from "@/lib/practice/schemas";
import { insufficientStock, limitReached, missing, PracticeError } from "./errors";
import { inWorkspace, type PracticeTransaction } from "./workspace";

type Reader = ReturnType<typeof getDb> | PracticeTransaction;
const fields = {
  id: practiceProducts.id, name: practiceProducts.name, description: practiceProducts.description,
  price: practiceProducts.price, category: practiceProducts.category, availableDate: practiceProducts.availableDate,
  isSeed: sql<boolean>`${practiceProducts.ownerWorkspaceId} is null`,
};
export const stock = sql<number>`coalesce(${practiceSeedInventory.stock}, ${practiceProducts.stock})`;
export const workspaceInventory = (workspaceId?: number) => and(
  eq(practiceSeedInventory.productId, practiceProducts.id),
  workspaceId === undefined ? sql`false` : eq(practiceSeedInventory.workspaceId, workspaceId),
);
const visible = (workspaceId?: number) => or(isNull(practiceProducts.ownerWorkspaceId), owned(workspaceId));
const owned = (workspaceId?: number) => workspaceId === undefined ? sql`false` : eq(practiceProducts.ownerWorkspaceId, workspaceId);
export const productFields = { ...fields, stock };

export async function listProducts(query: z.output<typeof productQuery>, workspaceId?: number) {
  const { limit, offset, category, search, inStock, mine } = query;
  const available = sql`(${stock} > 0 and ${practiceProducts.availableDate} <= ${practiceDate()})`;
  const filter = and(
    mine ? owned(workspaceId) : visible(workspaceId),
    category ? eq(practiceProducts.category, category) : undefined,
    search ? sql`strpos(lower(${practiceProducts.name}), lower(${search})) > 0` : undefined,
    inStock === undefined ? undefined : inStock ? available : sql`not ${available}`,
  );
  return getDb().transaction(async (tx) => {
    const rows = await tx.select(productFields).from(practiceProducts).leftJoin(practiceSeedInventory, workspaceInventory(workspaceId))
      .where(filter).orderBy(asc(practiceProducts.id)).limit(limit).offset(offset);
    const [summary] = await tx.select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(practiceProducts).leftJoin(practiceSeedInventory, workspaceInventory(workspaceId)).where(filter);
    return { rows, meta: { limit, offset, total: summary.total } };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function getProduct(id: number, workspaceId?: number, db: Reader = getDb()): Promise<Product> {
  const [product] = await db.select(productFields).from(practiceProducts).leftJoin(practiceSeedInventory, workspaceInventory(workspaceId))
    .where(and(eq(practiceProducts.id, id), visible(workspaceId)));
  if (!product) throw missing();
  return product;
}

export async function createProduct(workspaceId: number, input: ProductInput) {
  return inWorkspace(workspaceId, async (tx) => {
    if (await tx.$count(practiceProducts, owned(workspaceId)) >= productLimit) throw limitReached();
    const [product] = await tx.insert(practiceProducts).values({ ...input, ownerWorkspaceId: workspaceId })
      .returning({ ...fields, stock: practiceProducts.stock });
    return product;
  });
}

async function requireCustomProduct(tx: PracticeTransaction, workspaceId: number, id: number) {
  const product = await getProduct(id, workspaceId, tx);
  if (product.isSeed) throw new PracticeError(403, "SEED_PRODUCT_READONLY", "Produk seed hanya dapat dibaca.");
}

export async function updateProduct(workspaceId: number, id: number, input: z.output<typeof productPatch>) {
  return inWorkspace(workspaceId, async (tx) => {
    await requireCustomProduct(tx, workspaceId, id);
    const [product] = await tx.update(practiceProducts).set(input).where(and(eq(practiceProducts.id, id), owned(workspaceId)))
      .returning({ ...fields, stock: practiceProducts.stock });
    return product;
  });
}

export async function deleteProduct(workspaceId: number, id: number) {
  return inWorkspace(workspaceId, async (tx) => {
    await requireCustomProduct(tx, workspaceId, id);
    await tx.delete(practiceProducts).where(and(eq(practiceProducts.id, id), owned(workspaceId)));
    return { id };
  });
}

export function requireStock(product: Pick<Product, "availableDate" | "stock">, quantity: number, today = practiceDate()) {
  if (product.availableDate > today) throw new PracticeError(409, "NOT_AVAILABLE_YET", "Produk belum tersedia untuk dibeli.");
  if (product.stock < quantity) throw insufficientStock();
}
