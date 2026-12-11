"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { DashboardNotification } from "@/lib/dashboard-notifications";
import { field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { NotificationItem } from "./item";
import { useNotifications } from "./state";

export function NotificationList({ items, filters, missing }: {
  items: DashboardNotification[]; filters: { unread: string; type?: string; q?: string }; missing: boolean;
}) {
  const router = useRouter();
  const { feed, mark, refresh } = useNotifications();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(missing ? "Detail notifikasi ini sudah tidak tersedia." : "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { confirmDelete, confirmation } = useConfirmDelete();
  useEffect(() => () => clearTimeout(timer.current), []);

  function filter(key: string, value: string) {
    clearTimeout(timer.current);
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    if (value) params.set(key, value);
    else params.delete(key);
    router.replace("/admin/notifications?" + params, { scroll: false });
  }

  async function update(item?: DashboardNotification, open = false, hide = false) {
    setBusy(true);
    setMessage("");
    try {
      if (hide) {
        await request("/api/admin/notifications", "PATCH", { hideRead: true });
        await refresh();
        setMessage("Notifikasi yang sudah dibaca disembunyikan.");
      } else if ((!item || item.unread) && !await mark(item?.id, item?.unread)) throw new Error();
      if (open && item) {
        if (item.missing) setMessage("Detail notifikasi ini sudah tidak tersedia.");
        else router.push(item.href);
      }
      router.refresh();
    } catch {
      setMessage("Notifikasi gagal diperbarui. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const type = filters.unread === "true" ? "unread" : filters.type ?? "";
  return <section aria-label="Daftar notifikasi" className="space-y-3">
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 basis-48 text-sm">Cari notifikasi
        <input type="search" name="q" className={field} defaultValue={filters.q} maxLength={100} onChange={(event) => {
          clearTimeout(timer.current);
          const value = event.currentTarget.value.trim();
          timer.current = setTimeout(() => filter("q", value), 300);
        }} />
      </label>
      <label className="text-sm">Filter<select className={field} value={type} onChange={(event) => {
        clearTimeout(timer.current);
        const value = event.currentTarget.value;
        const params = new URLSearchParams(window.location.search);
        params.delete("page");
        params.delete("type");
        params.delete("unread");
        if (value === "unread") params.set("unread", "true");
        else if (value) params.set("type", value);
        router.replace("/admin/notifications?" + params, { scroll: false });
      }}>
        <option value="">Semua</option><option value="unread">Belum Dibaca</option>
        <option value="registration">Pendaftaran Akun</option><option value="feedback">Feedback</option>
        <option value="ad_request">Pengajuan Iklan</option><option value="comment">Komentar</option>
        <option value="security">Keamanan &amp; Audit</option>
      </select></label>
      <Button variant="outline" disabled={busy || !(feed?.unread ?? items.some((item) => item.unread))} onClick={() => void update()}>
        <Icon name="check" />Tandai Semua Dibaca</Button>
      <Button variant="outline" disabled={busy} onClick={() => confirmDelete({
        description: "Sembunyikan seluruh notifikasi yang sudah Anda baca?",
        onConfirm: () => void update(undefined, false, true),
      })}><Icon name="trash" />Hapus yang Sudah Dibaca</Button>
    </div>
    {message && <p role="status" className="text-sm text-muted">{message}</p>}
    {items.length ? <ul className="divide-y divide-rule overflow-hidden rounded-card border border-rule bg-card">
      {items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-1 p-2 sm:flex-nowrap">
        <Link href={item.href} prefetch={false} className="min-w-0 flex-1 rounded-lg p-2 hover:bg-[var(--color-hover)] focus-visible:outline-focus"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!busy) void update(item, true);
          }}><NotificationItem item={item} /></Link>
        {item.unread && <Button variant="outline" disabled={busy} onClick={() => void update(item)}>Tandai dibaca</Button>}
      </li>)}
    </ul> : <p className="rounded-card border border-rule bg-card p-4 text-muted">Tidak ada notifikasi untuk filter ini.</p>}
    {confirmation}
  </section>;
}
