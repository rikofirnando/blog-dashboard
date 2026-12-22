export const lessons = [
  [
    "GET",
    "Baca data|Read data",
    "/products?limit=10 → 200",
    "limit=101 → 400 · batas atas|limit=101 → 400 · upper bound",
    "/products/2147483647 → 404 · produk tidak ada|/products/2147483647 → 404 · missing product",
  ],
  [
    "POST",
    "Buat data atau jalankan aksi seperti login|Create data or trigger login",
    "/products + JSON → 201",
    "stock=-1 → 400 · stok negatif|stock=-1 → 400 · negative stock",
    "/auth/login → 401 · sandi salah|/auth/login → 401 · wrong password",
  ],
  [
    "PUT",
    "Ganti semua kolom yang bisa diedit|Replace all writable fields",
    "/products/{id} + 6 fields → 200",
    "price hilang → 400 · kelengkapan|missing price → 400 · completeness",
    "/products/1 + JSON → 403 · proteksi seed|/products/1 + JSON → 403 · seed protection",
  ],
  [
    "PATCH",
    "Ubah sebagian saja|Change selected fields",
    '/products/{id} + {"price":9000} → 200',
    "{} → 400 · perubahan kosong|{} → 400 · empty update",
    "price=0 → 400 · harga minimum|price=0 → 400 · minimum price",
  ],
  [
    "DELETE",
    "Hapus data milik sendiri|Remove your record",
    "/products/{id} → 200",
    "/products/1 → 403 · proteksi seed|/products/1 → 403 · seed protection",
    "/products/0 → 400 · batas ID|/products/0 → 400 · ID range",
  ],
  [
    "HEAD",
    "Cek status dan header saja. Hemat kuota saat memeriksa tautan, ukuran atau ETag.|Check status and headers only. Save bandwidth checking links, file sizes or ETags.",
    "/products → 200 · X-Total-Count",
    "/products/2147483647 → 404 · tanpa body|/products/2147483647 → 404 · no body",
    "limit=101 → 400 · batas paginasi|limit=101 → 400 · page size",
  ],
];

export const risks = ["Validasi|Validation", "Auth/Izin|Auth", "Boundary", "Not Found", "Format/Header"];
type Trial = { path: string; params?: Record<string, string>; body?: Record<string, unknown> };
export const challenges: [string, number, string, string, string, Trial?][] = [
  [
    "GET",
    2,
    "Offset negatif|Negative offset",
    "Bisa mundur sebelum halaman pertama?|Can we go before page one?",
    "/products?offset=-1 → 400 · VALIDATION_ERROR",
    { path: "/products", params: { offset: "-1" } },
  ],
  [
    "GET",
    1,
    "Sesi kedaluwarsa|Expired session",
    "Masih bisa baca profil?|Can you read the profile?",
    "/auth/me · Authorization: Bearer expired → 401 · success=false",
  ],
  [
    "GET",
    4,
    "Format ID|ID format",
    "Bagaimana jika ID berupa teks?|What about a text ID?",
    "/products/abc → 400 · VALIDATION_ERROR",
  ],
  [
    "POST",
    0,
    "Keranjang kosong|Empty cart",
    "Bolehkah checkout tanpa pilihan?|Can we check out with no selection?",
    "/checkout · QRIS → 400 · NO_ITEMS_SELECTED",
  ],
  [
    "POST",
    2,
    "Jumlah nol|Zero quantity",
    "Apakah count berubah?|Does count change?",
    '/cart/items {"productId":1,"quantity":0} → 400 · VALIDATION_ERROR',
    { path: "/cart/items", body: { productId: 1, quantity: 0 } },
  ],
  [
    "POST",
    4,
    "JSON rusak|Broken JSON",
    "Apa hasil jika kurung hilang?|What if a brace is missing?",
    '/products {"name": → 400 · error.details._body',
  ],
  [
    "POST",
    0,
    "Email sama|Repeated email",
    "Daftar dua kali dengan email yang sama?|Register twice with one email?",
    "/auth/register × 2 → 409 · success=false",
  ],
  [
    "PUT",
    4,
    "Tipe harga|Price type",
    "Apakah angka dalam tanda kutip diterima?|Is a quoted number accepted?",
    '/products/{id} · "price":"9000" → 400 · error.details.price',
  ],
  [
    "PUT",
    0,
    "Tanggal|Date",
    "Bagaimana dengan 30 Februari?|What about February 30?",
    "/products/{id} · availableDate=2026-02-30 → 400 · VALIDATION_ERROR",
  ],
  [
    "PATCH",
    2,
    "Batas stok|Stock cap",
    "Bisa menyimpan 10.000 unit?|Can you store 10,000 units?",
    '/products/{id} {"stock":10000} → 400 · error.details.stock',
    { path: "/products/{id}", params: { id: "1" }, body: { stock: 10000 } },
  ],
  [
    "PATCH",
    1,
    "Izin|Permissions",
    "Tanpa cookie dan token?|Without cookie or token?",
    '/products/{id} {"stock":2} → 401 · success=false',
  ],
  [
    "DELETE",
    3,
    "Hapus ulang|Repeat delete",
    "Apa hasil percobaan kedua?|What happens on retry?",
    "/products/{id} × 2 → 404 · NOT_FOUND",
  ],
  ["DELETE", 1, "Tanpa sesi|Signed out", "Bisakah tamu menghapus?|Can guests delete?", "/products/1 → 401 · success=false"],
  [
    "HEAD",
    4,
    "ID teks|Text ID",
    "Adakah pesan JSON ketika gagal?|Is there a JSON error?",
    "/products/abc → 400 · body.length === 0",
  ],
  [
    "HEAD",
    0,
    "Filter stok|Stock filter",
    "Bisa pakai kata yes?|Can we use yes?",
    "/products?inStock=yes → 400 · body.length === 0",
    { path: "/products", params: { inStock: "yes" } },
  ],
];
export function snippets(origin: string) {
  const url = origin + "/api/practice/products?limit=10&offset=0";
  return [
    [
      "Postman · Pre-request",
      `pm.environment.set("baseUrl", "${origin}/api/practice");
pm.environment.set("email", "qa+" + Date.now() + "@example.com");`,
    ],
    [
      "Postman · Post-response",
      `pm.test("Catalog", () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.headers.get("Content-Type")).to.include("application/json");
  pm.expect(pm.response.responseTime).to.be.below(500);
  const { success, data, meta } = pm.response.json();
  pm.expect(success).to.equal(true);
  pm.expect(meta).to.include({ limit: 10, offset: 0 });
  pm.expect(meta.total).to.be.a("number").and.at.least(data.length);
  if (data.length) pm.environment.set("productId", data[0].id);
});`,
    ],
    [
      "Playwright API",
      `import { test, expect } from "@playwright/test";
test("catalog", async ({ request }) => {
  const res = await request.get("${url}");
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.success).toBe(true);
  expect(body.meta.limit).toBe(10);
  expect(body.data.length).toBeLessThanOrEqual(10);
});`,
    ],
    [
      "Bruno",
      `// Pre Request
bru.setVar("stamp", String(Date.now()));
// Tests
test("catalog", () => {
  expect(res.getStatus()).to.equal(200);
  expect(res.getBody().meta.limit).to.equal(10);
});`,
    ],
    ["cURL", `curl -i '${url}'\ncurl -I '${url}'`],
  ];
}
