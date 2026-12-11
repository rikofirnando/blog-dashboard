import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { categories, couriers, orderStatuses, paymentMethods, type Checkout, type OrderItem } from "../lib/practice/schemas";

const id = () => integer("id").primaryKey().generatedByDefaultAsIdentity();
const time = (name: string) => timestamp(name, { withTimezone: true });

export const practiceUsers = pgTable("practice_users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  demo: boolean("demo").notNull().default(false),
});

export const practiceWorkspaces = pgTable("practice_workspaces", {
  id: id(),
  userId: integer("user_id").notNull().references(() => practiceUsers.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at"),
}, (t) => [
  uniqueIndex("practice_workspace_user").on(t.userId).where(sql`${t.expiresAt} is null`),
  index("practice_workspace_expiration").on(t.expiresAt),
]);

export const practiceSessions = pgTable("practice_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  workspaceId: integer("workspace_id").notNull().references(() => practiceWorkspaces.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at").notNull(),
}, (t) => [index("practice_session_expiration").on(t.expiresAt), index("practice_session_workspace").on(t.workspaceId)]);

export const practiceProducts = pgTable("practice_products", {
  id: integer("id").primaryKey().generatedByDefaultAsIdentity({ startWith: 1000 }),
  ownerWorkspaceId: integer("owner_workspace_id").references(() => practiceWorkspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull(),
  price: bigint("price", { mode: "number" }).notNull(),
  stock: integer("stock").notNull(),
  category: text("category", { enum: categories }).notNull(),
  availableDate: date("available_date").notNull(),
}, (t) => [
  index("practice_product_workspace").on(t.ownerWorkspaceId),
  check("practice_product_stock_nonnegative", sql`${t.stock} >= 0`),
  check("practice_product_price_positive", sql`${t.price} > 0`),
]);

export const practiceSeedInventory = pgTable("practice_seed_inventory", {
  workspaceId: integer("workspace_id").notNull().references(() => practiceWorkspaces.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => practiceProducts.id, { onDelete: "cascade" }),
  stock: integer("stock").notNull(),
}, (t) => [
  primaryKey({ columns: [t.workspaceId, t.productId] }),
  check("practice_seed_stock_nonnegative", sql`${t.stock} >= 0`),
]);

export const practiceCartItems = pgTable("practice_cart_items", {
  id: id(),
  workspaceId: integer("workspace_id").notNull().references(() => practiceWorkspaces.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => practiceProducts.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  selected: boolean("selected").notNull().default(true),
}, (t) => [
  uniqueIndex("practice_cart_product").on(t.workspaceId, t.productId),
  index("practice_cart_product_ref").on(t.productId),
  check("practice_cart_quantity_range", sql`${t.quantity} between 1 and 99`),
]);

export const practiceOrders = pgTable("practice_orders", {
  id: id(),
  workspaceId: integer("workspace_id").notNull().references(() => practiceWorkspaces.id, { onDelete: "cascade" }),
  invoice: text("invoice").notNull().unique(),
  status: text("status", { enum: orderStatuses }).notNull().default("PENDING_PAYMENT"),
  items: jsonb("items").$type<OrderItem[]>().notNull(),
  address: jsonb("address").$type<Checkout["address"]>().notNull(),
  courier: text("courier", { enum: couriers }).notNull(),
  paymentMethod: text("payment_method", { enum: paymentMethods }).notNull(),
  promoCode: text("promo_code"),
  subtotal: bigint("subtotal", { mode: "number" }).notNull(),
  discount: bigint("discount", { mode: "number" }).notNull(),
  shipping: bigint("shipping", { mode: "number" }).notNull(),
  total: bigint("total", { mode: "number" }).notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, (t) => [index("practice_order_workspace_id").on(t.workspaceId, t.id)]);

export const practiceRateLimits = pgTable("practice_rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: time("expires_at").notNull(),
}, (t) => [index("practice_limit_expiration").on(t.expiresAt)]);

export const practiceSettings = pgTable("practice_settings", {
  id: integer("id").primaryKey().default(1),
  enabled: boolean("enabled").notNull().default(true),
  performanceEnabled: boolean("performance_enabled").notNull().default(true),
}, (t) => [check("practice_settings_singleton", sql`${t.id} = 1`)]);
