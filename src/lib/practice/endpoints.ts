import { demoCredentials, practicePageLimit } from "./schemas";

export const base = "/api/practice";
export const tags = ["Auth", "Products", "Cart", "Orders", "System"] as const;
type Tag = typeof tags[number];
export type Params = Record<string, string>;
type Body = Record<string, unknown>;
export type Scenario = {
  label: string; params?: Params; body?: Body; expected: number[]; code?: string;
};
export type Endpoint = {
  tag: Tag; method: "GET" | "PUT" | "HEAD" | "POST" | "PATCH" | "DELETE"; path: string;
  title: string; why: string; public?: boolean; fields: string; errors?: number[];
  list?: boolean; scenarios: Scenario[];
};
const page = { limit: "10", offset: "0" };
const invalidLimit = { label: `limit=${practicePageLimit + 1} · 400`, params: { ...page, limit: String(practicePageLimit + 1) }, expected: [400], code: "VALIDATION_ERROR" };
const id = { id: "1" };
const manual = { id: "" };
const seed = { label: "Seed · 403", params: id, expected: [403], code: "SEED_PRODUCT_READONLY" };
const product = { name: "QA Monitor", description: "Test display", category: "Electronics", price: 900000, stock: 7, availableDate: "2025-01-01" };
const checkout = {
  address: { recipient: "Riko QA", phone: "080000000000", street: "Jalan Simulasi 12", city: "Bandung", postalCode: "40111" },
  courier: "REGULAR", paymentMethod: "QRIS",
};
const order = "id invoice status items total";
const item = "id product quantity selected";
const goods = "id name price stock isSeed";
const read = (label: string, params?: Params): Scenario => ({ label, params, expected: [200] });
export const endpoints: Endpoint[] = [
  { tag: "Auth", method: "POST", path: "/auth/login", public: true, title: "Masuk ke lab|Sign in",
    why: "Setiap login demo membuat workspace baru. Cek token dan ID workspace.|Each demo login starts a new workspace. Check the token and workspace ID.",
    fields: "user access_token token_type expires_in", errors: [401,429], scenarios: [
      { label: "Demo", body: demoCredentials, expected: [200] },
      { label: "Password · 401", body: { ...demoCredentials, password: "invalid" }, expected: [401], code: "INVALID_CREDENTIALS" },
    ] },
  { tag: "Auth", method: "POST", path: "/auth/register", public: true, title: "Daftar akun|Register",
    why: "Ganti email contoh. Pastikan konfirmasi cocok dan email unik.|Replace the sample email. Check matching passwords and unique email.",
    fields: "id name email workspaceId", errors: [409,422,429], scenarios: [
      { label: "Akun baru|New account", expected: [201], body: { name: "QA Student", email: "qa@example.com", password: demoCredentials.password, confirmPassword: demoCredentials.password, acceptTerms: true } },
    ] },
  { tag: "Auth", method: "GET", path: "/auth/me", title: "Profil sesi|Session profile",
    why: "Cocokkan workspaceId dengan sesi Shop sebelum menulis data.|Match workspaceId with Shop before writing data.",
    fields: "id name email demo workspaceId", scenarios: [read("Profil|Profile")] },
  { tag: "Auth", method: "POST", path: "/auth/logout", title: "Keluar|Sign out",
    why: "Setelah keluar, ulangi /auth/me untuk membuktikan sesi dicabut.|Repeat /auth/me to verify revocation.",
    fields: "loggedOut", scenarios: [read("Cabut sesi|Revoke session")] },
  { tag: "Products", method: "GET", path: "/products", public: true, title: "Katalog produk|Product catalog", list: true,
    why: "Cocokkan jumlah item dengan limit dan total hasil sebelum paginasi.|Compare the item count with the limit and total before pagination.",
    fields: goods, scenarios: [read("Positif · 10 produk|Positive · 10 products", page), read("Cari Monitor|Find Monitor", { ...page, search: "Monitor" }), read("Milik saya|My products", { ...page, mine: "true" }), invalidLimit] },
  { tag: "Products", method: "GET", path: "/products/{id}", public: true, title: "Detail produk|Product details",
    why: "Cek isSeed dan stok sebelum mencoba mutasi.|Check isSeed and stock before mutations.",
    fields: goods, scenarios: [read("Keyboard", id), read("Mouse", { id: "2" })] },
  { tag: "Products", method: "POST", path: "/products", title: "Buat produk|Create product",
    why: "Simpan ID hasilnya untuk PATCH dan DELETE di workspace ini.|Keep the ID for PATCH and DELETE in this workspace.",
    fields: goods, errors: [409], scenarios: [{ label: "Monitor", body: product, expected: [201] }, { label: "Stock · 400", body: { ...product, stock: -1 }, expected: [400], code: "VALIDATION_ERROR" }] },
  { tag: "Products", method: "HEAD", path: "/products", public: true, list: true, title: "Hitung produk|Count products",
    why: "Baca X-Total-Count tanpa JSON.|Read X-Total-Count without JSON.", fields: "X-Total-Count", scenarios: [read("Total",page),invalidLimit] },
  { tag: "Products", method: "HEAD", path: "/products/{id}", public: true, title: "Cek produk|Check product",
    why: "Cari X-Resource-Id saat produk ditemukan.|Look for X-Resource-Id on success.", fields: "X-Resource-Id",
    scenarios: [read("Keyboard",id),{label:"Missing · 404",params:{id:"2147483647"},expected:[404]}] },
  { tag: "Products", method: "PUT", path: "/products/{id}", title: "Ganti produk|Replace product",
    why: "Masukkan ID dari POST produk. Kirim keenam kolom, termasuk deskripsi.|Use the ID from POST products. Send all six fields including description.",
    fields: goods, scenarios: [{...read("Lengkap|Complete",manual),body:product},
      { label:"Tanpa harga · 400|Missing price · 400",params:id,body:{...product,price:undefined},expected:[400],code:"VALIDATION_ERROR" },
      {...seed,body:product}] },
  { tag: "Products", method: "PATCH", path: "/products/{id}", title: "Edit produk|Edit product",
    why: "Bandingkan perlindungan seed dengan perubahan stok produk sendiri.|Compare seed protection with a stock update on your own product.",
    fields: goods, scenarios: [{ ...seed, body: { stock: 3 } }, { ...read("Stok saya|My stock", manual), body: { stock: 5 } }] },
  { tag: "Products", method: "DELETE", path: "/products/{id}", title: "Hapus produk|Delete product",
    why: "Seed harus tetap ada. Periksa kembali ID produk sendiri setelah dihapus.|Seeds must survive. Check your own ID after deletion.",
    fields: "id", scenarios: [seed, read("Produk saya|My product", manual)] },
  { tag: "Cart", method: "GET", path: "/cart", title: "Isi keranjang|View cart",
    why: "Bedakan ID baris keranjang dengan ID produk di dalamnya.|Distinguish cart line IDs from product IDs.",
    fields: "items count", scenarios: [read("Keranjang|Cart")] },
  { tag: "Cart", method: "POST", path: "/cart/items", title: "Tambah item|Add item",
    why: "Produk baru menghasilkan 201. Pengulangan menambah kuantitas dengan 200.|A new line returns 201. Repeating increments quantity with 200.",
    fields: item, errors: [409], scenarios: [{ label: "Keyboard +1", body: { productId: 1, quantity: 1 }, expected: [201,200] }, { label: "Quantity · 400", body: { productId: 1, quantity: 0 }, expected: [400], code: "VALIDATION_ERROR" }] },
  { tag: "Cart", method: "PATCH", path: "/cart/items/{id}", title: "Ubah item|Update item",
    why: "Gunakan ID dari GET cart dan cek pilihan checkout.|Use an ID from GET cart and check checkout selection.",
    fields: item, errors: [409], scenarios: [{ ...read("Pilih dua|Select two", manual), body: { quantity: 2, selected: true } }, { ...read("Batalkan pilihan|Deselect", manual), body: { selected: false } }] },
  { tag: "Cart", method: "DELETE", path: "/cart/items/{id}", title: "Hapus item|Remove item",
    why: "Gunakan ID dari GET cart dan cek perubahan count.|Use an ID from GET cart and check count.",
    fields: "id", scenarios: [read("Hapus baris|Remove line", manual)] },
  { tag: "Orders", method: "GET", path: "/orders", title: "Riwayat pesanan|Order history", list: true,
    why: "Cocokkan invoice dan status dengan UI Orders.|Match invoices and statuses with Orders.",
    fields: order, scenarios: [read("10 pesanan|10 orders", page), invalidLimit] },
  { tag: "Orders", method: "GET", path: "/orders/{id}", title: "Detail pesanan|Order details",
    why: "Ambil ID dari GET orders lalu periksa rincian total.|Use an ID from GET orders and verify totals.",
    fields: order, scenarios: [read("Invoice", manual)] },
  { tag: "Orders", method: "POST", path: "/checkout", title: "Buat pesanan|Place order",
    why: "Isi keranjang dan pilih item dulu. Cek perpindahannya ke Orders.|Select items in the cart first. Check their transfer to Orders.",
    fields: order, errors: [409,422], scenarios: [{ label: "QRIS", body: checkout, expected: [201] }, { label: "Promo 10%", body: { ...checkout, promoCode: "QAHEMAT10" }, expected: [201] }] },
  { tag: "Orders", method: "POST", path: "/payments/simulate", title: "Simulasi pembayaran|Simulate payment",
    why: "Ganti orderId dari checkout. Status final tidak bisa diubah lagi.|Replace orderId from checkout. Final states cannot change.",
    fields: order, errors: [409], scenarios: ["PAID","PENDING","FAILED"].map(outcome => ({ ...read(outcome), body: { orderId: 1, outcome } })) },
  { tag: "System", method: "POST", path: "/workspace/reset", title: "Reset workspace|Reset workspace",
    why: "Menghapus produk custom, keranjang dan pesanan workspace aktif. Periksa kembali stok seed.|Deletes custom products, cart and orders in this workspace. Recheck seed stock.",
    fields: "reset", scenarios: [read("Reset")] },
];

export function parameters(e: Endpoint) {
  const names = e.path.includes("{id}") ? ["id"] : !e.list ? [] :
    ["limit", "offset", ...(e.tag === "Products" ? ["search", "category", "inStock", "mine"] : [])];
  return names.map(name => ({
    name, required: name === "id", in: name === "id" ? "path" : "query",
    schema: ["id","limit","offset"].includes(name) ? { type: "integer", minimum: name === "offset" ? 0 : 1, maximum: name === "limit" ? practicePageLimit : 2147483647 } :
      { type: ["mine","inStock"].includes(name) ? "boolean" : "string" },
    description: ({ id: "ID > 0", limit: `1–${practicePageLimit}`, offset: "Lewati N hasil|Skip N results", search: "Nama produk|Product name", category: "Electronics / Accessories / Books / Software", inStock: "Stok tersedia|In stock", mine: "Produk sendiri|Owned products" } as Params)[name],
  }));
}
export const statuses = (e: Endpoint) => [...new Set([...e.scenarios[0].expected, 400, ...(!e.public ? [401] : []), ...(!["GET","HEAD"].includes(e.method) ? [403] : []), 404, 429, ...e.errors ?? [], 500])].sort();
