import { describe, expect, it } from "vitest";
import { calculateTotals, invoiceNumber, isDisposableEmail, paymentTransition, practiceDate, productVariants, purchaseQuantity } from "./rules";
import { disposableDomains, productPatch, productQuery, registerInput } from "./schemas";

describe("aturan lab latihan", () => {
  it("menghitung ongkos setiap kurir, diskon yang dibulatkan ke bawah, dan promo gratis ongkir", () => {
    expect(calculateTotals(135_009, "NEXT_DAY", " qahemat10 ")).toEqual({
      subtotal: 135_009, discount: 13_500, shipping: 35_000, total: 156_509,
    });
    expect(calculateTotals(135_009, "CARGO", "GRATISONGKIR")).toMatchObject({ discount: 0, shipping: 0, total: 135_009 });
    expect(calculateTotals(10, "CARGO")).toMatchObject({ shipping: 50_000 });
    expect(calculateTotals(10, "REGULAR")).toMatchObject({ shipping: 15_000 });
    expect(calculateTotals(10, "REGULAR", "QAHEMAT10 GRATISONGKIR")).toBeNull();
  });

  it("menolak seluruh domain disposable dan subdomainnya secara case-insensitive", () => {
    for (const domain of disposableDomains) {
      expect(isDisposableEmail("test@" + domain)).toBe(true);
      expect(isDisposableEmail("test@nested." + domain.toUpperCase())).toBe(true);
      expect(isDisposableEmail("test@not" + domain)).toBe(false);
      expect(isDisposableEmail("test@" + domain + ".example.com")).toBe(false);
    }
  });

  it("membolehkan simulasi ulang hanya selama pesanan belum final", () => {
    expect(paymentTransition("PENDING_PAYMENT", "PENDING")).toBe("PENDING_PAYMENT");
    expect(paymentTransition("PENDING_PAYMENT", "PAID")).toBe("PAID");
    expect(paymentTransition("PENDING_PAYMENT", "FAILED")).toBe("FAILED");
    for (const status of ["PAID", "FAILED"] as const) {
      for (const outcome of ["PAID", "PENDING", "FAILED"] as const) expect(paymentTransition(status, outcome)).toBeNull();
    }
  });

  it("menggunakan tanggal WIB pada ketersediaan dan invoice", () => {
    const rollover = new Date("2026-12-10T17:00:00Z");
    expect(practiceDate(rollover)).toBe("2026-12-11");
    expect(invoiceNumber(36, rollover)).toBe("INV-20261211-000010");
  });

  it("memvalidasi parameter dan mempertahankan deskripsi ketika PATCH hanya mengubah stok", () => {
    expect(productPatch.parse({ stock: 0 })).toEqual({ stock: 0 });
    expect(productPatch.safeParse({}).success).toBe(false);
    expect(productQuery.parse({ inStock: "false" })).toEqual({ limit: 10, offset: 0, inStock: false });
    expect(productQuery.safeParse({ limit: "101", offset: "-1" }).success).toBe(false);
    expect(registerInput.safeParse({
      name: "Nama Fiktif", email: "TEST@EXAMPLE.COM", password: "Password123", confirmPassword: "Password124", acceptTerms: true,
    }).success).toBe(false);
  });
});

it("checks quantity against stock and the cart limit", () => {
  for (const input of ["0","-1","1.2","abc","","4","1e0"]) expect(purchaseQuantity(input,3)).toBeNull();
  expect(purchaseQuantity("1",0)).toBeNull();
  expect(purchaseQuantity("100",120)).toBeNull();
  expect(purchaseQuantity("3",3)).toBe(3);
  expect(productVariants("Accessories","Kabel USB")[1][1]).toBe("2 m");
  expect(productVariants("Other","Monitor")[0][0]).toBe("black");
});
