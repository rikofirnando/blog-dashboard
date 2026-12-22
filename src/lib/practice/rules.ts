import { disposableDomains, type Checkout, type OrderStatus, type outcomes } from "./schemas";

export const shippingRates = { REGULAR: 15_000, NEXT_DAY: 35_000, CARGO: 50_000 } as const;
export const productLimit = 50;
export const orderLimit = 100;

export function isDisposableEmail(email: string) {
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  return disposableDomains.some((blocked) => domain === blocked || domain.endsWith("." + blocked));
}

export function calculateTotals(subtotal: number, courier: Checkout["courier"], promoCode?: string) {
  const promo = promoCode?.trim().toUpperCase();
  if (promo && promo !== "QAHEMAT10" && promo !== "GRATISONGKIR") return null;
  const discount = promo === "QAHEMAT10" ? Math.floor(subtotal / 10) : 0;
  const shipping = promo === "GRATISONGKIR" ? 0 : shippingRates[courier];
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

export function paymentTransition(status: OrderStatus, outcome: typeof outcomes[number]): OrderStatus | null {
  if (status !== "PENDING_PAYMENT") return null;
  return outcome === "PENDING" ? status : outcome;
}

export function practiceDate(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function invoiceNumber(id: number, date: Date) {
  return "INV-" + practiceDate(date).replaceAll("-", "") + "-" + id.toString(36).toUpperCase().padStart(6, "0");
}

export function productVariants(category: string, name: string) {
  if (/cable|kabel/i.test(name)) return [["short","1 m","1 m"],["long","2 m","2 m"]];
  if (category === "Software") return [["personal","Pribadi","Personal"],["team","Tim","Team"]];
  if (category === "Books") return [["soft","Sampul lunak","Paperback"],["hard","Sampul keras","Hardcover"]];
  return [["black","Hitam","Black"],["white","Putih","White"],
    category === "Accessories" ? ["blue","Biru","Blue"] : ["navy","Navy","Navy"]];
}

export function purchaseQuantity(raw: string, stock: number) {
  const value = Number(raw);
  return /^\d+$/.test(raw) && value >= 1 && value <= Math.min(stock, 99) ? value : null;
}
