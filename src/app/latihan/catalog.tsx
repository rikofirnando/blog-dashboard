"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/app/admin/status-badge";
import { categories, maxPrice, type Product } from "@/lib/practice/schemas";
import { practiceDate, productVariants, purchaseQuantity } from "@/lib/practice/rules";
import { ErrorText, mutate, SignInPrompt, useLab, useLabAction, useLabQuery, Waiting } from "./client";
import { control, money } from "./common";
import { Field, TextField } from "./forms";

const icons = { Electronics: "grid", Accessories: "tag", Books: "articles", Software: "codeBlock" } as const;
const pageSize = 12;
export type CatalogFilters = { search: string; category: string; inStock: string; mine: boolean; page: number };

function ProductArt({ category }: { category: Product["category"] }) {
  return <div className="grid min-h-24 place-items-center rounded-md bg-paper text-accent [&_svg]:size-10" aria-hidden="true">
    <Icon name={icons[category]} />
  </div>;
}

function ProductStock({ product, prefix }: { product: Product; prefix: string }) {
  const { t } = useLab();
  const future = product.availableDate > practiceDate();
  return <div className="space-y-2">
    <StatusBadge testId={prefix + "-availability-status"} tone={future ? "amber" : product.stock ? "green" : "gray"}>
      {future ? t("Segera Hadir", "Coming soon") : product.stock ? t("Tersedia", "Available") : t("Stok Habis", "Out of stock")}
    </StatusBadge>
    <p className="text-sm text-muted"><span data-testid={prefix + "-stock-value"}>{t("Stok", "Stock")} {product.stock}</span>
      {" · "}<time dateTime={product.availableDate} data-testid={prefix + "-available-date"}>{product.availableDate}</time>
    </p>
  </div>;
}

export function Catalog({ filters }: { filters: CatalogFilters }) {
  const { locale, href, t, profile, ready, toast } = useLab();
  const router = useRouter();
  const [editing, setEditing] = useState<Product | "new">();
  const editTrigger = useRef<HTMLElement | null>(null);
  const { pending, error, run, clear } = useLabAction();
  const { mine, page, search, category, inStock } = filters;
  const query = { ...(search ? { search } : {}), ...(category ? { category } : {}), ...(inStock ? { inStock } : {}), ...(mine ? { mine: "true" } : {}) };
  const params = new URLSearchParams({ ...query, limit: String(pageSize), offset: String((page - 1) * pageSize) });
  const products = useLabQuery<Product[]>(ready && (!mine || profile) ? "/products?" + params : null);
  const openEditor = (product: Product | "new", trigger: HTMLElement) => {
    editTrigger.current = trigger;
    clear();
    setEditing(product);
  };
  const productUrl = (nextPage: number) => href("/shop", { ...query, page: String(nextPage) });
  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="font-display text-4xl font-bold">{t("Marketplace Latihan", "Practice Marketplace")}</h1>
        <p className="mt-2 text-muted">{t("Cari produk, latih CRUD, lalu jalankan checkout simulasi.", "Find products, practice CRUD, and run a simulated checkout.")}</p>
      </div>
      {mine && profile && <Button data-testid="shop-product-add-button" onClick={(event) => openEditor("new", event.currentTarget)}>
        <Icon name="plus" small />{t("Tambah Produk", "Add product")}
      </Button>}
    </header>
    <nav className="flex flex-wrap gap-2" aria-label={t("Tampilan produk", "Product views")}>
      <Button asChild variant={mine ? "outline" : "default"}><Link href={href("/shop")} aria-current={!mine ? "page" : undefined}
        data-testid="shop-catalog-tab-link">{t("Katalog", "Catalog")}</Link></Button>
      <Button asChild variant={mine ? "default" : "outline"}><Link href={href("/shop", { mine: "true" })} aria-current={mine ? "page" : undefined}
        data-testid="shop-my-products-tab-link">{t("Produk Saya", "My products")}</Link></Button>
    </nav>
    {mine && !profile ? <SignInPrompt testId="shop-products-signin" /> : <>
      <form className="grid items-end gap-3 rounded-card border border-rule bg-card p-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
        key={params.toString()} onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const filters = Object.fromEntries([...data.entries()].filter(([, value]) => !!value)) as Record<string, string>;
          router.push(href("/shop", { ...filters, ...(mine ? { mine: "true" } : {}) }));
        }}>
        <TextField testId="shop-search-input" name="search" type="search" maxLength={80} defaultValue={search}
          label={t("Cari produk", "Find products")} placeholder={t("Nama produk…", "Product name…")} />
        <label className="space-y-1.5 text-sm font-semibold">{t("Kategori", "Category")}
          <select name="category" className={control} defaultValue={category} data-testid="shop-category-select">
            <option value="">{t("Semua kategori", "All categories")}</option>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-semibold">{t("Stok", "Stock")}
          <select name="inStock" className={control} defaultValue={inStock} data-testid="shop-stock-select">
            <option value="">{t("Semua status", "All statuses")}</option>
            <option value="true">{t("Tersedia", "Available")}</option>
            <option value="false">{t("Belum tersedia atau habis", "Coming soon or out of stock")}</option>
          </select>
        </label>
        <Button type="submit" data-testid="shop-filter-submit-button">{t("Terapkan", "Apply")}</Button>
      </form>
      <ErrorText error={products.error ?? (!editing ? error : undefined)} testId="shop-products-alert" />
      {!products.response && !products.error && <Waiting testId="shop-products-loading" />}
      {products.response?.data.length === 0 && <p role="status" data-testid="shop-products-empty-message">{t("Tidak ada produk yang cocok.", "No products match.")}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label={t("Daftar produk", "Product list")}>
        {products.response?.data.map((product) => <li key={product.id}>
          <Card className="flex h-full flex-col gap-3 p-4 sm:p-4" data-testid={`shop-product-card-${product.id}`}>
            <ProductArt category={product.category} />
            <div className="flex-1 space-y-1">
              <p className="text-xs font-semibold text-muted" translate="no">{product.category}</p>
              <h2 className="break-words text-lg font-semibold">{product.name}</h2>
              <p className="font-semibold tabular-nums" data-testid={`shop-product-price-${product.id}`}>{money(product.price)}</p>
            </div>
            <ProductStock product={product} prefix={`shop-product-${product.id}`} />
            <Button asChild variant="outline"><Link href={href("/shop/" + product.id)} data-testid={`shop-product-detail-link-${product.id}`}
              aria-label={t("Lihat produk ", "View product ") + product.name}>{t("Lihat produk", "View product")}</Link></Button>
            {mine && <div className="flex flex-wrap gap-2">
              <Button variant="ghost" data-testid={`shop-product-edit-button-${product.id}`} disabled={pending}
                onClick={(event) => openEditor(product, event.currentTarget)}>{t("Edit", "Edit")}</Button>
              <ConfirmDialog testId={`shop-product-delete-${product.id}`} title={t("Hapus produk?", "Delete product?")}
                description={product.name} trigger={t("Hapus", "Delete")} confirm={t("Hapus produk", "Delete product")}
                cancel={t("Batal", "Cancel")} close={t("Tutup", "Close")} pending={pending} onConfirm={async () => {
                  if (await run(() => mutate("/products/" + product.id, "DELETE"))) {
                    products.reload();
                    toast(t("Produk dihapus.", "Product deleted."));
                  }
                }} />
            </div>}
          </Card>
        </li>)}
      </ul>
      {products.response?.meta && <Pagination page={page} total={products.response.meta.total} href={productUrl} size={pageSize}
        locale={locale} testId="shop-products-pagination" itemLabel={t("produk", "products")} />}
      {page > 1 && products.response?.data.length === 0 && <Button asChild variant="outline">
        <Link href={productUrl(1)} data-testid="shop-products-first-link">{t("Kembali ke halaman awal", "Return to the first page")}</Link>
      </Button>}
    </>}
    {editing && <ProductEditor product={editing === "new" ? undefined : editing} busy={pending} error={error}
      returnFocus={() => editTrigger.current?.focus()}
      onClose={() => { setEditing(undefined); clear(); }} onSave={async (input) => {
        const path = editing === "new" ? "/products" : "/products/" + editing.id;
        if (await run(() => mutate(path, editing === "new" ? "POST" : "PATCH", input))) {
          setEditing(undefined);
          products.reload();
          toast(t("Produk disimpan.", "Product saved."));
        }
      }} />}
  </section>;
}

function ProductEditor({ product, busy, error, onClose, onSave, returnFocus }: {
  product?: Product; busy: boolean; error: unknown; onClose: () => void;
  onSave: (input: Record<string, string | number>) => Promise<void>; returnFocus: () => void;
}) {
  const { t } = useLab();
  return <Modal open onOpenChange={(open) => { if (!open) onClose(); }} dismissible={!busy}
    returnFocus={returnFocus} testId="shop-product-editor-dialog" closeLabel={t("Tutup", "Close")}
    title={product ? t("Edit produk", "Edit product") : t("Tambah produk", "Add product")}
    description={t("Produk ini terlihat di workspace Anda.", "This product is visible in your workspace.")}>
    <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const input = Object.fromEntries(data) as Record<string, string | number>;
      void onSave({ ...input, price: Number(input.price), stock: input.stock === "" ? -1 : Number(input.stock) });
    }}>
      <TextField name="name" label={t("Nama", "Name")} testId="shop-product-name-input" error={error} defaultValue={product?.name}
        help={t("3–80 karakter.", "3–80 characters.")} required />
      <TextField name="price" label={t("Harga (Rupiah)", "Price (Rupiah)")} testId="shop-product-price-input" type="number"
        error={error} min={1} max={maxPrice} defaultValue={product?.price} required />
      <TextField name="stock" label={t("Stok", "Stock")} testId="shop-product-stock-input" type="number" error={error}
        min={0} max={9999} defaultValue={product?.stock} required />
      <Field testId="shop-product-category-select" field="category" label={t("Kategori", "Category")} error={error}>
        <select id="shop-product-category-select" data-testid="shop-product-category-select" name="category" className={control} defaultValue={product?.category}>
          {categories.map((item) => <option key={item}>{item}</option>)}
        </select>
      </Field>
      <TextField name="availableDate" label={t("Tanggal tersedia", "Available date")} type="date" testId="shop-product-date-input"
        error={error} defaultValue={product?.availableDate ?? practiceDate()} required />
      <Field label={t("Deskripsi", "Description")} help={t("Maksimal 500 karakter.", "500 characters maximum.")}
        field="description" error={error} testId="shop-product-description-input">
        <textarea name="description" className={control} rows={3} id="shop-product-description-input"
          data-testid="shop-product-description-input" defaultValue={product?.description} />
      </Field>
      <div className="sm:col-span-2"><ErrorText error={error} testId="shop-product-editor-alert" />
        <Button type="submit" disabled={busy} className="mt-2" data-testid="shop-product-save-button">{t("Simpan produk", "Save product")}</Button>
      </div>
    </form>
  </Modal>;
}

export function ProductDetail({ id }: { id: number }) {
  const { ready, profile, href, t, toast } = useLab();
  const record = useLabQuery<Product>(ready ? "/products/" + id : null);
  const { error, pending, run } = useLabAction();
  const router = useRouter();
  const product = record.response?.data;
  const [raw, setRaw] = useState("1");
  const [variant, setVariant] = useState("");
  const stock = product?.stock ?? 0;
  const limit = Math.min(stock, 99);
  const quantity = purchaseQuantity(raw, stock);
  const variants = productVariants(product?.category ?? "", product?.name ?? "");
  const selected = variants.find(([key]) => key === variant) ?? variants[0];
  const canBuy = !!quantity && !!product && product.stock > 0 && product.availableDate <= practiceDate();
  async function add(selectOnly: boolean) {
    if (!canBuy || pending) return;
    if (await run(() => mutate("/cart/items", "POST", { productId: id, quantity, ...(selectOnly ? { selectOnly: true } : {}) }))) {
      if (selectOnly) router.push(href("/checkout"));
      else toast(t("Produk ditambahkan ke keranjang.", "Product added to cart."));
    }
  }
  return <section className="space-y-4">
    <Button asChild variant="outline"><Link href={href("/shop")} data-testid="product-catalog-back-link">{t("Kembali ke katalog", "Back to catalog")}</Link></Button>
    <ErrorText error={record.error} testId="product-detail-alert" />
    {!product && !record.error && <Waiting testId="product-detail-loading" />}
    {product && <Card className="grid gap-6 md:grid-cols-[2fr_3fr] [&>div:first-child]:min-h-48 [&>div:first-child_svg]:size-24">
      <ProductArt category={product.category} />
      <div className="min-w-0 space-y-4">
        <p className="text-sm font-semibold text-muted" translate="no">{product.category}</p>
        <h1 className="break-words font-display text-3xl font-bold">{product.name}</h1>
        <p className="text-2xl text-accent font-bold tabular-nums" data-testid="product-detail-price">{money(product.price)}</p>
        <ProductStock prefix="product-detail" product={product} />
        <p className="whitespace-pre-wrap break-words">{product.description}</p>
        <fieldset disabled={!stock || pending} className="border-t border-rule pt-4">
          <legend className="font-semibold">{t("Varian", "Variant")}</legend>
          <div className="flex flex-wrap gap-2">{variants.map(([key,idLabel,enLabel]) =>
            <button key={key} data-testid={"product-variant-option-"+key} aria-pressed={selected[0]===key}
              className="rounded-md border border-rule px-4 py-2 aria-pressed:border-accent aria-pressed:bg-[var(--color-accent-soft)] aria-pressed:text-accent focus-visible:outline-accent disabled:opacity-50"
              onClick={() => setVariant(key)}>{t(idLabel,enLabel)}</button>)}</div>
          <p className="mt-2 text-xs text-muted">{t("Varian simulasi untuk latihan UI automation. Tidak disimpan di pesanan.", "Practice variants are not saved with orders.")}</p>
        </fieldset>
        <label htmlFor="product-qty" className="block font-semibold">{t("Jumlah", "Quantity")}</label>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" aria-label={t("Kurangi jumlah","Decrease quantity")} data-testid="product-qty-decrease"
            disabled={pending || !quantity || quantity<=1} onClick={()=>setRaw(String(Number(raw)-1))}>−</Button>
          <input id="product-qty" data-testid="product-qty-input" type="number" min={1} max={stock} step={1} value={raw}
            disabled={!stock || pending} className="w-20 rounded-md border border-rule bg-paper p-2 text-center"
            aria-invalid={!!stock && !quantity} aria-describedby={!quantity && stock ? "qty-error" : undefined}
            onChange={event=>setRaw(event.target.value)}
            onKeyDown={event=>{if (!event.altKey && !event.ctrlKey && !event.metaKey && /^[a-z]$/i.test(event.key)) {event.preventDefault();setRaw("");}}}/>
          <Button variant="outline" aria-label={t("Tambah jumlah","Increase quantity")} data-testid="product-qty-increase"
            disabled={pending || !quantity || quantity>=limit} onClick={()=>setRaw(String(Number(raw)+1))}>+</Button>
          <span className="text-sm text-muted" data-testid="product-stock-text">{stock ? stock+t(" tersisa"," left") : t("Stok habis","Sold out")}{stock>99 && t(" · maks. 99"," · max. 99")}</span>
        </div>
        {!!stock && !quantity && <p id="qty-error" data-testid="product-qty-error" role="alert">{t("Masukkan bilangan bulat 1–","Enter a whole number from 1–")}{limit}.</p>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-rule pt-4" aria-live="polite" data-testid="product-subtotal">
          <span>{t(selected[1],selected[2])} · {money(product.price)} × {quantity ?? "-"}</span>
          <strong>Subtotal {quantity ? money(product.price*quantity) : "-"}</strong>
        </div>
        {profile ? <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!canBuy || pending} onClick={() => void add(false)} data-testid="product-add-cart-button">
            {t("+ Keranjang", "+ Cart")}</Button>
          <Button disabled={!canBuy || pending} onClick={() => void add(true)} data-testid="product-buy-now-button">{t("Beli Sekarang", "Buy now")}</Button>
        </div> : <SignInPrompt testId="product-buy-signin" />}
        <ErrorText error={error} testId="product-cart-alert" />
      </div>
    </Card>}
  </section>;
}
