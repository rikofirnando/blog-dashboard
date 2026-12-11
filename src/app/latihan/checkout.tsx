"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusBadge } from "@/app/admin/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { calculateTotals, shippingRates } from "@/lib/practice/rules";
import { couriers, outcomes, paymentMethods, type CartItem, type Checkout, type Order, type OrderStatus, type Totals } from "@/lib/practice/schemas";
import { type Cart, ErrorText, mutate, SignInPrompt, useLab, useLabAction, useLabQuery, Waiting } from "./client";
import { control, link, money } from "./common";
import { Field, TextField } from "./forms";

const courierLabels = { REGULAR: ["Reguler", "Regular"], NEXT_DAY: ["Next Day", "Next Day"], CARGO: ["Kargo", "Cargo"] } as const;
const paymentLabels = { VA_BRI: "Virtual Account BRI", VA_BCA: "Virtual Account BCA", QRIS: "QRIS", E_WALLET: "E-Wallet", COD: "COD" } as const;
const outcomeLabels = {
  PAID: ["Sukses / Lunas", "Success / Paid"], PENDING: ["Menunggu Pembayaran", "Pending payment"], FAILED: ["Gagal / Timeout", "Failed / Timeout"],
} as const;
const statusLabels = {
  PAID: ["Pembayaran Berhasil", "Payment successful"], PENDING_PAYMENT: outcomeLabels.PENDING, FAILED: ["Pembayaran Gagal", "Payment failed"],
} as const;

const subtotalOf = (items: CartItem[]) => items.reduce((sum, item) => sum + (item.selected ? item.product.price * item.quantity : 0), 0);

function TotalsPanel({ totals, prefix }: { totals: Totals; prefix: string }) {
  const { t } = useLab();
  const labels = [
    ["subtotal", t("Subtotal", "Subtotal"), money(totals.subtotal)],
    ["discount", t("Diskon", "Discount"), totals.discount ? "−" + money(totals.discount) : money(0)],
    ["shipping", t("Ongkos Kirim", "Shipping"), money(totals.shipping)],
    ["total", t("Total", "Total"), money(totals.total)],
  ];
  return <dl className="space-y-2 tabular-nums">
    {labels.map(([key, label, value]) => <div key={key} className={"flex justify-between gap-3 " + (key === "total" ? "border-t border-rule pt-3 text-lg font-bold" : "")}>
      <dt>{label}</dt><dd className="text-right" data-testid={prefix + "-" + key + "-value"}>{value}</dd>
    </div>)}
  </dl>;
}

function CourierSelect({ value, update, prefix }: { value: Checkout["courier"]; update: (value: Checkout["courier"]) => void; prefix: string }) {
  const { t } = useLab();
  return <Field label={t("Kurir", "Courier")} field="courier" testId={prefix + "-courier-select"}>
    <select className={control} id={prefix + "-courier-select"} data-testid={prefix + "-courier-select"} name="courier"
      value={value} onChange={(event) => update(event.target.value as Checkout["courier"])}>
      {couriers.map((item) => <option key={item} value={item}>{t(courierLabels[item][0], courierLabels[item][1])} · {money(shippingRates[item])}</option>)}
    </select>
  </Field>;
}

function PromoInput({ value, update, subtotal, courier, prefix, error }: {
  value: string; update: (value: string) => void; subtotal: number; courier: Checkout["courier"]; prefix: string; error?: unknown;
}) {
  const { t } = useLab();
  const valid = calculateTotals(subtotal, courier, value);
  return <div className="space-y-1">
    <TextField label={t("Kode promo", "Promo code")} name="promoCode" autoComplete="off" spellCheck={false}
      value={value} onChange={(event) => update(event.target.value)} maxLength={50} testId={prefix + "-promo-input"} error={error}
      help={t("QAHEMAT10 untuk diskon 10% atau GRATISONGKIR untuk ongkir Rp0.", "QAHEMAT10 for 10% off or GRATISONGKIR for free shipping.")} />
    {!valid && <p role="status" data-testid={prefix + "-promo-invalid-message"} className="text-sm text-[var(--color-danger)]">
      {t("Kode promo tidak berlaku.", "Invalid promo code.")}
    </p>}
  </div>;
}

export function CartPage() {
  const { href, profile, t, toast } = useLab();
  const cart = useLabQuery<Cart>(profile ? "/cart" : null);
  const { run, pending, error } = useLabAction();
  const [promo, setPromo] = useState("");
  const [courier, setCourier] = useState<Checkout["courier"]>("REGULAR");
  const items = cart.response?.data.items ?? [];
  const subtotal = subtotalOf(items);
  async function change(id: number, method: "PATCH" | "DELETE", input?: { quantity?: number; selected?: boolean }) {
    if (await run(() => mutate("/cart/items/" + id, method, input))) {
      cart.reload();
      if (method === "DELETE") toast(t("Item dihapus dari keranjang.", "Item removed from cart."));
    }
  }
  return <section className="space-y-5">
    <h1 className="font-display text-4xl font-bold">{t("Keranjang", "Cart")}</h1>
    {!profile ? <SignInPrompt testId="cart-signin" /> : <>
      <ErrorText error={cart.error ?? error} testId="cart-request-alert" />
      {!cart.response && !cart.error && <Waiting testId="cart-items-loading" />}
      {cart.response && <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
        <div className="space-y-3">
          {items.length === 0 && <Card className="space-y-3">
            <p role="status" data-testid="cart-items-empty-message">{t("Keranjang kosong.", "Your cart is empty.")}</p>
            <Button asChild><Link href={href("/shop")} data-testid="cart-empty-shop-link">{t("Buka katalog", "Browse catalog")}</Link></Button>
          </Card>}
          {items.map((item) => <CartRow key={item.id + ":" + item.quantity} item={item} pending={pending} change={change} />)}
        </div>
        <Card className="space-y-4">
          <h2 className="font-display text-xl font-bold">{t("Ringkasan keranjang", "Cart summary")}</h2>
          <CourierSelect value={courier} update={setCourier} prefix="cart" />
          <PromoInput value={promo} update={setPromo} subtotal={subtotal} courier={courier} prefix="cart" />
          <TotalsPanel totals={calculateTotals(subtotal, courier, promo) ?? calculateTotals(subtotal, courier)!} prefix="cart" />
          {items.some((item) => item.selected) ? <Button asChild><Link href={href("/checkout", { courier, ...(promo ? { promo } : {}) })}
            data-testid="cart-checkout-link">{t("Lanjut ke checkout", "Continue to checkout")}</Link></Button>
            : <p className="text-sm text-muted" role="status" data-testid="cart-selection-empty-message">{t("Pilih item untuk melanjutkan checkout.", "Select items to continue to checkout.")}</p>}
        </Card>
      </div>}
    </>}
  </section>;
}

function CartRow({ item, pending, change }: {
  item: CartItem; pending: boolean; change: (id: number, method: "PATCH" | "DELETE", input?: { quantity?: number; selected?: boolean }) => Promise<void>;
}) {
  const { href, t } = useLab();
  const [quantity, setQuantity] = useState(String(item.quantity));
  return <Card data-testid={`cart-item-row-${item.id}`} className="space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <h2 className="break-words font-semibold"><Link href={href("/shop/" + item.product.id)} className={link}
          data-testid={`cart-item-product-link-${item.id}`}>{item.product.name}</Link></h2>
        <p className="text-sm text-muted" data-testid={`cart-item-unit-price-${item.id}`}>{money(item.product.price)}</p>
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" name={`selected-${item.id}`} data-testid={`cart-item-selected-checkbox-${item.id}`} disabled={pending} checked={item.selected}
          onChange={(event) => void change(item.id, "PATCH", { selected: event.target.checked })} />
        {t("Pilih untuk checkout", "Select for checkout")}
      </label>
    </div>
    <form noValidate className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault();
      void change(item.id, "PATCH", { quantity: Number(quantity) });
    }}>
      <Button variant="outline" aria-label={t("Kurangi kuantitas", "Decrease quantity")} data-testid={`cart-item-qty-minus-button-${item.id}`}
        disabled={pending || item.quantity <= 1} onClick={() => void change(item.id, "PATCH", { quantity: item.quantity - 1 })}>−</Button>
      <div className="w-24"><TextField name="quantity" testId={`cart-item-qty-input-${item.id}`} label={t("Kuantitas", "Quantity")} type="number"
        min={1} max={99} value={quantity} disabled={pending} onChange={(event) => setQuantity(event.target.value)} /></div>
      <Button variant="outline" aria-label={t("Tambah kuantitas", "Increase quantity")} data-testid={`cart-item-qty-plus-button-${item.id}`}
        disabled={pending || item.quantity >= 99} onClick={() => void change(item.id, "PATCH", { quantity: item.quantity + 1 })}>+</Button>
      <Button variant="outline" type="submit" disabled={pending} data-testid={`cart-item-qty-update-button-${item.id}`}>{t("Perbarui", "Update")}</Button>
      <ConfirmDialog testId={`cart-item-remove-${item.id}`} title={t("Hapus item keranjang?", "Remove cart item?")} description={item.product.name}
        trigger={t("Hapus", "Remove")} confirm={t("Hapus item", "Remove item")} close={t("Tutup", "Close")}
        cancel={t("Batal", "Cancel")} pending={pending} onConfirm={() => change(item.id, "DELETE")} />
    </form>
    <p className="text-sm tabular-nums" data-testid={`cart-item-total-value-${item.id}`}>{t("Total item", "Line total")} {money(item.product.price * item.quantity)}</p>
  </Card>;
}

function PaymentDetails({ method, prefix }: { method: Checkout["paymentMethod"]; prefix: string }) {
  const { t } = useLab();
  const va = method === "VA_BRI" ? "0000 0000 0000 0001" : "0000 0000 0000 0002";
  return <div className="rounded-md border border-rule bg-paper p-3 text-sm" data-testid={prefix + "-payment-details"}>
    <strong data-testid={prefix + "-simulation-badge"} translate="no">SIMULASI</strong>
    <p className="mt-1">
      {method === "QRIS" ? t("Placeholder QRIS SIMULASI", "SIMULASI QRIS placeholder") :
        method === "VA_BRI" || method === "VA_BCA" ? <>{t("Nomor VA fiktif", "Fictitious VA number")} <code data-testid={prefix + "-va-number"}>{va}</code></> :
          method === "COD" ? t("Pembayaran simulasi saat pesanan tiba.", "Simulated payment on delivery.") :
            t("Pembayaran dompet digital simulasi.", "Simulated digital wallet payment.")}
    </p>
    {method === "QRIS" && <div role="img" aria-label={t("Placeholder QRIS SIMULASI", "SIMULASI QRIS placeholder")}
      data-testid={prefix + "-qris-placeholder"} className="mt-2 grid size-24 place-items-center rounded border-2 border-dashed border-accent font-mono text-xs text-accent" translate="no">SIMULASI</div>}
  </div>;
}

function OutcomeSelect({ prefix }: { prefix: string }) {
  const { t } = useLab();
  return <Field label={t("Simulasi Hasil Pembayaran", "Simulate payment result")} testId={prefix + "-outcome-select"} field="outcome">
    <select id={prefix + "-outcome-select"} data-testid={prefix + "-outcome-select"} name="outcome" className={control}>
      {outcomes.map((item) => <option key={item} value={item}>{t(outcomeLabels[item][0], outcomeLabels[item][1])}</option>)}
    </select>
  </Field>;
}

export function CheckoutPage({ initialCourier, initialPromo }: { initialCourier: Checkout["courier"]; initialPromo: string }) {
  const { profile, t, href } = useLab();
  const router = useRouter();
  const cart = useLabQuery<Cart>(profile ? "/cart" : null);
  const { run, pending, error } = useLabAction();
  const [courier, setCourier] = useState(initialCourier);
  const [promo, setPromo] = useState(initialPromo);
  const [method, setMethod] = useState<Checkout["paymentMethod"]>("VA_BRI");
  const items = cart.response?.data.items.filter((item) => item.selected) ?? [];
  const subtotal = subtotalOf(items);
  const totals = calculateTotals(subtotal, courier, promo) ?? calculateTotals(subtotal, courier)!;
  return <section className="space-y-5">
    <h1 className="font-display text-4xl font-bold">Checkout</h1>
    {!profile ? <SignInPrompt testId="checkout-signin" /> : <>
      <ErrorText error={cart.error} testId="checkout-cart-alert" />
      {!cart.response && !cart.error && <Waiting testId="checkout-cart-loading" />}
      {cart.response && !items.length && <Card className="space-y-3">
        <p role="status" data-testid="checkout-selection-empty-message">{t("Pilih item di keranjang untuk checkout.", "Select items in your cart to check out.")}</p>
        <Button asChild variant="outline"><Link href={href("/cart")} data-testid="checkout-back-to-cart-link">{t("Buka keranjang", "Open cart")}</Link></Button>
      </Card>}
      {items.length > 0 && <form noValidate className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]" onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const address = Object.fromEntries(["recipient", "phone", "street", "city", "postalCode", "notes"].map((key) => [key, data.get(key)]));
        const result = await run(async () => {
          const order = await mutate<Order>("/checkout", "POST", { address, courier, paymentMethod: method, promoCode: promo });
          try {
            await mutate<Order>("/payments/simulate", "POST", { orderId: order.id, outcome: data.get("outcome") });
            return { id: order.id, simulated: true };
          } catch {
            return { id: order.id, simulated: false };
          }
        });
        if (result) router.push(href("/orders/" + result.id, result.simulated ? undefined : { simulation: "error" }));
      }}>
        <div className="space-y-4">
          <Card className="grid gap-4 sm:grid-cols-2">
            <h2 className="font-display text-xl font-bold sm:col-span-2">{t("Alamat pengiriman", "Shipping address")}</h2>
            {([
              ["recipient", "Nama penerima", "Recipient", "text"],
              ["phone", "Telepon", "Phone", "tel"],
              ["street", "Alamat", "Street address", "text"],
              ["city", "Kota", "City", "text"],
              ["postalCode", "Kode pos (5 digit)", "Postal code (5 digits)", "text"],
              ["notes", "Catatan (opsional)", "Notes (optional)", "text"],
            ] as const).map(([name, id, en, type]) => <TextField key={name} name={name} field={"address." + name} label={t(id, en)} type={type}
              inputMode={name === "postalCode" ? "numeric" : undefined} autoComplete="off" required={name !== "notes"} error={error}
              testId={`checkout-${name === "postalCode" ? "postal-code" : name}-input`} />)}
            <CourierSelect value={courier} update={setCourier} prefix="checkout" />
          </Card>
          <Card className="space-y-4">
            <h2 className="font-display text-xl font-bold">{t("Pembayaran simulasi", "Simulated payment")}</h2>
            <Field label={t("Metode bayar", "Payment method")} testId="checkout-payment-method-select" field="paymentMethod" error={error}>
              <select name="paymentMethod" id="checkout-payment-method-select" data-testid="checkout-payment-method-select" className={control}
                value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>
                {paymentMethods.map((key) => <option key={key} value={key}>{paymentLabels[key]}</option>)}
              </select>
            </Field>
            <PaymentDetails method={method} prefix="checkout" />
            <OutcomeSelect prefix="checkout" />
          </Card>
        </div>
        <Card className="space-y-4">
          <h2 className="font-display text-xl font-bold">{t("Ringkasan pesanan", "Order summary")}</h2>
          <ul className="space-y-2 text-sm">
            {items.map(({ id, product, quantity }) => <li key={id} className="break-words" data-testid={`checkout-item-row-${id}`}>{quantity} × {product.name}</li>)}
          </ul>
          <PromoInput value={promo} update={setPromo} subtotal={subtotal} courier={courier} prefix="checkout" error={error} />
          <TotalsPanel totals={totals} prefix="checkout" />
          <ErrorText error={error} testId="checkout-submit-alert" />
          <Button type="submit" disabled={pending} data-testid="checkout-submit-button">{t("Buat pesanan simulasi", "Place simulated order")}</Button>
        </Card>
      </form>}
    </>}
  </section>;
}

function OrderBadge({ status, testId }: { status: OrderStatus; testId: string }) {
  const { t } = useLab();
  return <StatusBadge testId={testId} tone={status === "PAID" ? "green" : status === "FAILED" ? "red" : "amber"}>
    {t(statusLabels[status][0], statusLabels[status][1])}
  </StatusBadge>;
}

export function OrdersPage({ page }: { page: number }) {
  const { profile, t, href, locale } = useLab();
  const size = 12;
  const orders = useLabQuery<Order[]>(profile ? "/orders?limit=" + size + "&offset=" + (page - 1) * size : null);
  return <section className="space-y-5">
    <h1 className="font-display text-4xl font-bold">{t("Riwayat Pesanan", "Order History")}</h1>
    {!profile ? <SignInPrompt testId="orders-signin" /> : <>
      <ErrorText error={orders.error} testId="orders-list-alert" />
      {!orders.response && !orders.error && <Waiting testId="orders-list-loading" />}
      {orders.response?.data.length === 0 && <p role="status" data-testid="orders-list-empty-message">{t("Tidak ada pesanan di halaman ini.", "There are no orders on this page.")}</p>}
      <ul className="space-y-3">
        {orders.response?.data.map((order) => <li key={order.id}><Card className="flex flex-wrap items-center justify-between gap-3" data-testid={`orders-order-row-${order.id}`}>
          <Link href={href("/orders/" + order.id)} className={link} data-testid={`orders-invoice-link-${order.id}`} translate="no">{order.invoice}</Link>
          <OrderBadge status={order.status} testId={`orders-payment-status-${order.id}`} />
          <p className="tabular-nums font-semibold" data-testid={`orders-total-price-${order.id}`}>{money(order.total)}</p>
        </Card></li>)}
      </ul>
      {orders.response?.meta && <Pagination total={orders.response.meta.total} page={page} size={size} locale={locale} testId="orders-list-pagination"
        itemLabel={t("pesanan", "orders")} href={(page) => href("/orders", { page: String(page) })} />}
      {page > 1 && orders.response?.data.length === 0 && <Button asChild variant="outline">
        <Link href={href("/orders")} data-testid="orders-list-first-link">{t("Kembali ke halaman awal", "Return to the first page")}</Link>
      </Button>}
    </>}
  </section>;
}

export function OrderDetail({ id, simulationError }: { id: number; simulationError: boolean }) {
  const { profile, t, href, toast } = useLab();
  const record = useLabQuery<Order>(profile ? "/orders/" + id : null);
  const { run, error, pending } = useLabAction();
  const [retried, setRetried] = useState(false);
  const order = record.response?.data;
  return <section className="space-y-5">
    <Button asChild variant="outline"><Link href={href("/orders")} data-testid="order-history-back-link">{t("Riwayat pesanan", "Order history")}</Link></Button>
    {!profile ? <SignInPrompt testId="order-detail-signin" /> : <>
      <ErrorText error={record.error} testId="order-detail-alert" />
      {!order && !record.error && <Waiting testId="order-detail-loading" />}
      {order && <>
        <Card className="space-y-3">
          <h1 className="break-words font-display text-3xl font-bold" data-testid="order-invoice-number" translate="no">{order.invoice}</h1>
          <OrderBadge status={order.status} testId="order-payment-status" />
          <p role="status" data-testid="order-payment-result-message">{t(statusLabels[order.status][0], statusLabels[order.status][1])} · <strong translate="no">SIMULASI</strong></p>
          {simulationError && !retried && <p role="alert" data-testid="order-simulation-request-alert">
            {t("Pesanan tersimpan. Periksa status pembayaran atau ulangi simulasi jika masih menunggu.",
              "The order was saved. Check the payment status or retry the simulation if it is still pending.")}
          </p>}
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
          <Card className="space-y-3">
            <h2 className="font-display text-xl font-bold">{t("Rincian pembelian", "Purchase details")}</h2>
            <ul className="divide-y divide-rule">
              {order.items.map((item) => <li key={item.productId} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto]" data-testid={`order-item-row-${item.productId}`}>
                <p className="min-w-0 break-words font-semibold">{item.name}</p>
                <p className="text-sm tabular-nums" data-testid={`order-item-line-price-${item.productId}`}>
                  {item.quantity} × {money(item.unitPrice)} = {money(item.lineTotal)}
                </p>
              </li>)}
            </ul>
            <h3 className="font-semibold">{t("Alamat pengiriman", "Shipping address")}</h3>
            <address className="break-words whitespace-pre-wrap text-sm not-italic">{order.address.recipient} · {order.address.phone}<br />
              {order.address.street}, {order.address.city} {order.address.postalCode}
              {order.address.notes && <><br />{order.address.notes}</>}
            </address>
            <p className="text-sm">{t("Kurir", "Courier")} · {t(courierLabels[order.courier][0], courierLabels[order.courier][1])}</p>
          </Card>
          <Card className="space-y-4">
            <h2 className="font-display text-xl font-bold">{t("Rincian pembayaran", "Payment breakdown")}</h2>
            <TotalsPanel totals={order} prefix="order" />
            {order.promoCode && <p className="text-sm" translate="no">{order.promoCode}</p>}
            <p>{paymentLabels[order.paymentMethod]}</p>
            <PaymentDetails method={order.paymentMethod} prefix="order" />
            {order.status === "PENDING_PAYMENT" && <form className="space-y-3" onSubmit={async (event) => {
              event.preventDefault();
              const outcome = new FormData(event.currentTarget).get("outcome");
              if (await run(() => mutate("/payments/simulate", "POST", { orderId: id, outcome }))) {
                setRetried(true);
                record.reload();
                toast(t("Simulasi pembayaran diproses.", "Payment simulation processed."));
              }
            }}>
              <OutcomeSelect prefix="order" />
              <Button type="submit" disabled={pending} data-testid="order-payment-simulate-button">{t("Jalankan simulasi", "Run simulation")}</Button>
            </form>}
            <ErrorText error={error} testId="order-payment-alert" />
          </Card>
        </div>
      </>}
    </>}
  </section>;
}
