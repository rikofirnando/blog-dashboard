"use client";

import { SingleSelect } from "@/components/ui/single-select";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { DashboardNotification } from "@/lib/dashboard-notifications";
import { field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { DataPopup } from "../data-controls";
import { LoadState } from "../ui/feedback";
import { useDashboardEnglish } from "../language";
import { NotificationItem } from "./item";
import { useNotifications } from "./state";

export function NotificationList({ items, filters, missing, now }: {
  now: number;
  items: DashboardNotification[]; filters: { unread: string; type?: string; q?: string }; missing: boolean;
}) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const [refreshing, navigate] = useTransition();
  const [failed, setFailed] = useState(false);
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
    navigate(() => router.replace("/admin/notifications?" + params, { scroll: false }));
  }

  function changeType(value: string) {
    clearTimeout(timer.current);
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    params.delete("type");
    params.delete("unread");
    if (value === "unread") params.set("unread", "true");
    else if (value) params.set("type", value);
    navigate(() => router.replace("/admin/notifications?" + params, { scroll: false }));
  }

  async function update(item?: DashboardNotification, open = false, hide = false) {
    setBusy(true);
    setFailed(false);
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
      setFailed(true);
      setMessage("Notifikasi gagal diperbarui. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const type = filters.unread === "true" ? "unread" : filters.type ?? "";
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });
  const today = day.format(now);
  const yesterday = day.format(now - 86_400_000);
  const week = day.format(now - 6 * 86_400_000);
  const groups = [
    { title: en ? "Today" : "Hari ini", items: [] as DashboardNotification[] },
    { title: en ? "Yesterday" : "Kemarin", items: [] as DashboardNotification[] },
    { title: en ? "Last 7 days" : "7 hari terakhir", items: [] as DashboardNotification[] },
    { title: en ? "Older" : "Lebih lama", items: [] as DashboardNotification[] },
  ];
  for (const item of items) {
    const date = day.format(new Date(item.createdAt));
    const index = date === today ? 0 : date === yesterday ? 1 : date >= week ? 2 : 3;
    groups[index].items.push(item);
  }
  return <section aria-label={en ? "Notification list" : "Daftar notifikasi"} className="space-y-4" aria-busy={busy || refreshing}>
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 basis-48 text-sm">Cari notifikasi
        <input type="search" name="q" className={field} defaultValue={filters.q} maxLength={100} onChange={(event) => {
          clearTimeout(timer.current);
          const value = event.currentTarget.value.trim();
          timer.current = setTimeout(() => filter("q", value), 300);
        }} />
      </label>
      <label className="text-sm">Filter<SingleSelect className="mt-1 block min-w-0" value={type} onValueChange={nextValue => changeType(nextValue)}>
        <option value="">Semua</option><option value="unread">Belum Dibaca</option>
        <option value="registration">Pendaftaran Akun</option><option value="feedback">Feedback</option>
        <option value="ad_request">Pengajuan Iklan</option><option value="comment">Komentar</option>
        <option value="security">Keamanan &amp; Audit</option>
      </SingleSelect></label>
      <Button variant="outline" disabled={busy || !(feed?.unread ?? items.some((item) => item.unread))} onClick={() => void update()}>
        <Icon name="check" />Tandai Semua Dibaca</Button>
      <DataPopup label={en ? "Notification actions" : "Aksi notifikasi"} disabled={busy}
        testId="notifications-actions-menu">{(close) => <Button variant="ghost" onClick={() => {
          close();
          confirmDelete({
            description: en ? "Hide all notifications you have read?" : "Sembunyikan seluruh notifikasi yang sudah Anda baca?",
            onConfirm: () => void update(undefined, false, true),
          });
        }}><Icon name="trash" />{en ? "Hide read notifications" : "Hapus yang sudah dibaca"}</Button>}</DataPopup>
    </div>
    <div role="group" aria-label={en ? "Notification categories" : "Kategori notifikasi"} className="flex flex-wrap gap-2">
      {[["", en ? "All" : "Semua"], ["unread", en ? "Unread" : "Belum dibaca"],
        ["comment", en ? "Comments" : "Komentar"], ["feedback", "Feedback"],
        ["security", en ? "Security and audit" : "Keamanan dan audit"]].map(([value, label]) => (
        <Button key={value} variant={type === value ? "default" : "outline"} aria-pressed={type === value} onClick={() => changeType(value)}>
          {label}
        </Button>
      ))}
    </div>
    {message && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-[var(--color-danger)]" : "text-sm text-muted"}>{message}</p>}
    <LoadState refreshing={refreshing || busy} empty={!items.length ? (en ? "No notifications match these filters." : "Tidak ada notifikasi untuk filter ini.") : undefined}>
      {groups.filter((group) => group.items.length).map((group) => <section key={group.title} className="mb-4 space-y-2">
        <h2 className="text-sm font-semibold text-muted">{group.title}</h2>
        <ul className="divide-y divide-rule rounded-panel border border-rule bg-card">
          {group.items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-1 p-2 sm:flex-nowrap">
        <Link href={item.href} prefetch={false} className="min-w-0 flex-1 rounded-lg p-2 hover:bg-[var(--color-hover)] focus-visible:outline-focus"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!busy) void update(item, true);
          }}><NotificationItem item={item} english={en} referenceTime={now} /></Link>
        {item.unread && <Button variant="outline" disabled={busy} onClick={() => void update(item)}>Tandai dibaca</Button>}
      </li>)}
        </ul>
      </section>)}
    </LoadState>
    {confirmation}
  </section>;
}
