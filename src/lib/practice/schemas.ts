import { z } from "zod";

export const categories = ["Electronics", "Accessories", "Books", "Software"] as const;
export const couriers = ["REGULAR", "NEXT_DAY", "CARGO"] as const;
export const paymentMethods = ["VA_BRI", "VA_BCA", "QRIS", "E_WALLET", "COD"] as const;
export const outcomes = ["PAID", "PENDING", "FAILED"] as const;
export const orderStatuses = ["PENDING_PAYMENT", "PAID", "FAILED"] as const;
export const demoCredentials = { email: "student@learnwithriko.my.id", password: "Latihan123!" };
export const disposableDomains = [
  "yopmail.com", "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com",
  "temp-mail.org", "sharklasers.com", "trashmail.com", "getnada.com", "dispostable.com", "maildrop.cc",
] as const;

const clean = (max: number) => z.string().trim().max(max).refine((value) => !value.includes("\0"));
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const loginInput = z.strictObject({ email, password: z.string().min(1).max(64) });
export const registerInput = z.strictObject({
  name: clean(50).pipe(z.string().min(3)),
  email,
  password: z.string().min(8).max(64).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/),
  confirmPassword: z.string().max(64),
  acceptTerms: z.literal(true),
}).refine(({ password, confirmPassword }) => password === confirmPassword, {
  path: ["confirmPassword"], message: "Konfirmasi harus sama dengan kata sandi.",
});

const dbIntegerMax = 2_147_483_647;
export const practicePageLimit = 50;
const unsignedParam = (min: number, max: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(min).max(max));
export const idParam = unsignedParam(1, dbIntegerMax);
const pagination = {
  limit: unsignedParam(1, practicePageLimit).default(10),
  offset: unsignedParam(0, dbIntegerMax).default(0),
};
export const orderQuery = z.strictObject(pagination);
export const productQuery = z.strictObject({
  ...pagination,
  search: clean(80).optional(),
  category: z.enum(categories).optional(),
  inStock: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  mine: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});
export const maxPrice = 1_000_000_000_000;
export const productInput = z.strictObject({
  name: clean(80).pipe(z.string().min(3)),
  description: clean(500).default(""),
  price: z.int().min(1).max(maxPrice),
  stock: z.int().min(0).max(9999),
  category: z.enum(categories),
  availableDate: z.iso.date().refine((value) => value >= "0001-01-01"),
});
export const productReplace = productInput.extend({ description: clean(500) });
export const productPatch = productInput.omit({ description: true }).partial().extend({ description: clean(500).optional() }).refine((value) => Object.keys(value).length > 0, {
  message: "Kirim setidaknya satu perubahan.",
});
const id = z.int().min(1).max(dbIntegerMax);
const quantity = z.int().min(1).max(99);
export const cartAdd = z.strictObject({
  productId: id, quantity, selectOnly: z.boolean().optional(),
});
export const cartPatch = z.strictObject({
  quantity: quantity.optional(), selected: z.boolean().optional(),
}).refine((value) => value.quantity !== undefined || value.selected !== undefined, {
  message: "Kirim kuantitas atau pilihan checkout.",
});
export const checkoutInput = z.strictObject({
  address: z.strictObject({
    recipient: clean(80).pipe(z.string().min(3)),
    phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/),
    street: clean(250).pipe(z.string().min(5)),
    city: clean(80).pipe(z.string().min(2)),
    postalCode: z.string().regex(/^\d{5}$/),
    notes: clean(250).default(""),
  }),
  courier: z.enum(couriers),
  paymentMethod: z.enum(paymentMethods),
  promoCode: clean(50).transform((value) => value.toUpperCase()).optional(),
});
export const paymentInput = z.strictObject({ orderId: id, outcome: z.enum(outcomes) });
export const practiceAdminInput = z.discriminatedUnion("intent", [
  z.strictObject({ intent: z.literal("settings"), enabled: z.boolean(), performanceEnabled: z.boolean() }),
  z.strictObject({ intent: z.literal("reset") }),
]);

export type ProductInput = z.output<typeof productInput>;
export type Product = ProductInput & { id: number; isSeed: boolean };
export type CartItem = { id: number; product: Product; quantity: number; selected: boolean };
export type OrderItem = { productId: number; name: string; unitPrice: number; quantity: number; lineTotal: number };
export type OrderStatus = typeof orderStatuses[number];
export type Totals = { subtotal: number; discount: number; shipping: number; total: number };
export type Checkout = z.output<typeof checkoutInput>;
export type Order = Totals & Omit<Checkout, "promoCode"> & {
  id: number; invoice: string; status: OrderStatus; items: OrderItem[];
  promoCode: string | null; createdAt: string;
};
export type PracticeProfile = { id: number; name: string; email: string; demo: boolean; workspaceId: number };
export type PaginationMeta = { limit: number; offset: number; total: number };
export type PracticeEnvelope<T> = { success: true; data: T; error: null; meta: PaginationMeta | null } |
  { success: false; data: null; error: { code: string; message: string; details: Record<string, string[]> | null }; meta: null };
