import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { practiceCartItems, practiceOrders, practiceProducts, practiceSeedInventory } from "@/db/practice-schema";
import { calculateTotals, invoiceNumber, orderLimit, paymentTransition, practiceDate } from "@/lib/practice/rules";
import type { cartAdd, cartPatch, Checkout, Order, CartItem, orderQuery, paymentInput } from "@/lib/practice/schemas";
import { limitReached, missing, PracticeError } from "./errors";
import { getProduct, productFields, requireStock, workspaceInventory } from "./products";
import { inWorkspace, type PracticeTransaction } from "./workspace";

const inCart = (workspaceId: number) => eq(practiceCartItems.workspaceId, workspaceId);
const inOrders = (workspaceId: number) => eq(practiceOrders.workspaceId, workspaceId);
type Reader = ReturnType<typeof getDb> | PracticeTransaction;

export async function getCart(workspaceId: number, db: Reader = getDb()) {
  const items = await db.select({
    id: practiceCartItems.id, quantity: practiceCartItems.quantity, selected: practiceCartItems.selected, product: productFields,
  }).from(practiceCartItems).innerJoin(practiceProducts, eq(practiceProducts.id, practiceCartItems.productId))
    .leftJoin(practiceSeedInventory, workspaceInventory(workspaceId))
    .where(inCart(workspaceId)).orderBy(asc(practiceCartItems.id));
  return { items, count: items.reduce((sum, item) => sum + item.quantity, 0) };
}

export async function addCartItem(workspaceId: number, { productId, quantity, selectOnly }: z.output<typeof cartAdd>) {
  return inWorkspace(workspaceId, async (tx) => {
    const product = await getProduct(productId, workspaceId, tx);
    const [existing] = await tx.select().from(practiceCartItems)
      .where(and(inCart(workspaceId), eq(practiceCartItems.productId, productId)));
    const next = selectOnly ? quantity : (existing?.quantity ?? 0) + quantity;
    if (next > 99) throw limitReached();
    requireStock(product, next);
    if (selectOnly) await tx.update(practiceCartItems).set({ selected: false }).where(inCart(workspaceId));
    const [item] = await tx.insert(practiceCartItems).values({ workspaceId, productId, quantity: next })
      .onConflictDoUpdate({
        target: [practiceCartItems.workspaceId, practiceCartItems.productId],
        set: { quantity: next, selected: selectOnly || existing?.selected || false },
      }).returning({ id: practiceCartItems.id, quantity: practiceCartItems.quantity, selected: practiceCartItems.selected });
    return { item: { ...item, product }, created: existing === undefined };
  });
}

export async function updateCartItem(workspaceId: number, id: number, input: z.output<typeof cartPatch>) {
  return inWorkspace(workspaceId, async (tx) => {
    const filter = and(inCart(workspaceId), eq(practiceCartItems.id, id));
    const [existing] = await tx.select({ productId: practiceCartItems.productId }).from(practiceCartItems).where(filter);
    if (!existing) throw missing();
    const product = await getProduct(existing.productId, workspaceId, tx);
    if (input.quantity !== undefined) requireStock(product, input.quantity);
    const [item] = await tx.update(practiceCartItems).set(input).where(filter)
      .returning({ id: practiceCartItems.id, quantity: practiceCartItems.quantity, selected: practiceCartItems.selected });
    return { ...item, product };
  });
}

export async function deleteCartItem(workspaceId: number, id: number) {
  return inWorkspace(workspaceId, async (tx) => {
    const [item] = await tx.delete(practiceCartItems).where(and(inCart(workspaceId), eq(practiceCartItems.id, id)))
      .returning({ id: practiceCartItems.id });
    if (!item) throw missing();
    return item;
  });
}

function toOrder(order: typeof practiceOrders.$inferSelect): Order {
  const { id, invoice, status, items, address, courier, paymentMethod, promoCode, subtotal, discount, shipping, total, createdAt } = order;
  return { id, invoice, status, items, address, courier, paymentMethod, promoCode, subtotal, discount, shipping, total, createdAt: createdAt.toISOString() };
}

async function reserveStock(tx: PracticeTransaction, workspaceId: number, { product, quantity }: CartItem) {
  if (product.isSeed) {
    const stock = product.stock - quantity;
    await tx.insert(practiceSeedInventory).values({ workspaceId, productId: product.id, stock })
      .onConflictDoUpdate({ target: [practiceSeedInventory.workspaceId, practiceSeedInventory.productId], set: { stock } });
  } else {
    await tx.update(practiceProducts).set({ stock: product.stock - quantity })
      .where(and(eq(practiceProducts.id, product.id), eq(practiceProducts.ownerWorkspaceId, workspaceId)));
  }
}

export async function checkout(workspaceId: number, input: Checkout) {
  return inWorkspace(workspaceId, async (tx) => {
    const selected = (await getCart(workspaceId, tx)).items.filter((item) => item.selected);
    if (!selected.length) throw new PracticeError(400, "NO_ITEMS_SELECTED", "Pilih item yang akan dibeli.");
    if (await tx.$count(practiceOrders, inOrders(workspaceId)) >= orderLimit) throw limitReached();
    const now = new Date();
    const today = practiceDate(now);
    const items = selected.map(({ product, quantity }) => {
      requireStock(product, quantity, today);
      return { productId: product.id, name: product.name, unitPrice: product.price, quantity, lineTotal: product.price * quantity };
    });
    const totals = calculateTotals(items.reduce((sum, item) => sum + item.lineTotal, 0), input.courier, input.promoCode);
    if (!totals) throw new PracticeError(422, "PROMO_INVALID", "Kode promo tidak berlaku.", { promoCode: ["Gunakan QAHEMAT10 atau GRATISONGKIR."] });
    for (const item of selected) await reserveStock(tx, workspaceId, item);
    const { rows: [{ id }] } = await tx.execute<{ id: number }>(
      sql`select nextval(pg_get_serial_sequence('practice_orders', 'id'))::integer as id`,
    );
    const [order] = await tx.insert(practiceOrders)
      .values({ ...input, ...totals, id, workspaceId, items, promoCode: input.promoCode || null, invoice: invoiceNumber(id, now), createdAt: now })
      .returning();
    await tx.delete(practiceCartItems).where(and(inCart(workspaceId), eq(practiceCartItems.selected, true)));
    return toOrder(order);
  });
}

async function restoreStock(tx: PracticeTransaction, workspaceId: number, items: Order["items"]) {
  for (const { productId, quantity } of items) {
    await tx.update(practiceSeedInventory).set({ stock: sql`${practiceSeedInventory.stock} + ${quantity}` })
      .where(and(eq(practiceSeedInventory.workspaceId, workspaceId), eq(practiceSeedInventory.productId, productId)));
    await tx.update(practiceProducts).set({ stock: sql`${practiceProducts.stock} + ${quantity}` })
      .where(and(eq(practiceProducts.id, productId), eq(practiceProducts.ownerWorkspaceId, workspaceId)));
  }
}

export async function simulatePayment(workspaceId: number, { orderId, outcome }: z.output<typeof paymentInput>) {
  return inWorkspace(workspaceId, async (tx) => {
    const filter = and(inOrders(workspaceId), eq(practiceOrders.id, orderId));
    const [order] = await tx.select().from(practiceOrders).where(filter);
    if (!order) throw missing();
    const status = paymentTransition(order.status, outcome);
    if (!status) throw new PracticeError(409, "ORDER_FINAL", "Pembayaran pesanan ini sudah final.");
    if (status === "FAILED") await restoreStock(tx, workspaceId, order.items);
    await tx.update(practiceOrders).set({ status }).where(filter);
    return toOrder({ ...order, status });
  });
}

export async function listOrders(workspaceId: number, { limit, offset }: z.output<typeof orderQuery>) {
  return getDb().transaction(async (tx) => {
    const rows = await tx.select().from(practiceOrders).where(inOrders(workspaceId)).orderBy(asc(practiceOrders.id))
      .limit(limit).offset(offset);
    const total = await tx.$count(practiceOrders, inOrders(workspaceId));
    return { rows: rows.map(toOrder), meta: { limit, offset, total } };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function getOrder(workspaceId: number, id: number) {
  const [order] = await getDb().select().from(practiceOrders).where(and(inOrders(workspaceId), eq(practiceOrders.id, id)));
  if (!order) throw missing();
  return toOrder(order);
}
