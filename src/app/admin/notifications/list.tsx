"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { CheckCheck, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { DashboardNotification } from "@/lib/dashboard-notifications";
import { field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { collectionToolbarOutline, DataPopup } from "../data-controls";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { LoadState } from "../ui/feedback";
import { useDashboardEnglish } from "../language";
import { NotificationItem } from "./item";
import { useNotifications } from "./state";

export function NotificationList({ items, filters, missing, now }: {
  now: number;
  items: DashboardNotification[]; filters: { unread: string; type?: string; q?: string }; missing: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const en = useDashboardEnglish();
  const [refreshing, navigate] = useTransition();
  const [failed, setFailed] = useState(false);
  const { unreadCount, isUnread, marking, mark, refresh } = useNotifications();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const tabs = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { confirmDelete, confirmation } = useConfirmDelete();
  useEffect(() => () => clearTimeout(timer.current), []);

  function filter(key: string, value: string) {
    clearTimeout(timer.current);
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    if (value) params.set(key, value);
    else params.delete(key);
    navigate(() => router.replace(path + "?" + params, { scroll: false }));
  }

  function changeType(value: string) {
    clearTimeout(timer.current);
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    params.delete("type");
    params.delete("unread");
    if (value === "unread") params.set("unread", "true");
    else if (value) params.set("type", value);
    navigate(() => router.replace(path + "?" + params, { scroll: false }));
  }

  async function hideRead() {
    setBusy(true);
    setFailed(false);
    setMessage("");
    try {
      await request("/api/admin/notifications", "PATCH", { hideRead: true });
      await refresh();
      router.refresh();
      setMessage(en ? "Read notifications hidden." : "Notifikasi yang sudah dibaca disembunyikan.");
    } catch {
      setFailed(true);
      setMessage(en ? "Could not hide notifications. Try again." : "Notifikasi gagal disembunyikan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const type = filters.unread === "true" ? "unread" : filters.type ?? "";
  const categories = [
    { id: "", label: en ? "All" : "Semua", onSelect: () => changeType("") },
    { id: "unread", label: en ? "Unread" : "Belum dibaca", count: unreadCount, onSelect: () => changeType("unread") },
    { id: "comment", label: en ? "Comments" : "Komentar", onSelect: () => changeType("comment") },
    { id: "feedback", label: "Feedback", onSelect: () => changeType("feedback") },
    { id: "security", label: en ? "Security and audit" : "Keamanan dan audit", onSelect: () => changeType("security") },
  ];
  const activeTab = ["unread", "comment", "feedback", "security"].includes(type) ? type : "";
  const detailMissing = en ? "Notification details are unavailable." : "Detail notifikasi ini sudah tidak tersedia.";

  async function read(item: DashboardNotification, open = false) {
    if (busy) return;
    if (item.unread) {
      if (type === "unread" && document.activeElement?.closest("li[data-unread]")) {
        tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
      }
      if (!await mark(item.id)) return;
    }
    if (open) {
      setFailed(false);
      if (item.missing) setMessage(detailMissing);
      else router.push(item.href);
    }
  }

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
    const unread = isUnread(item);
    if (type === "unread" && !unread) continue;
    const date = day.format(new Date(item.createdAt));
    const index = date === today ? 0 : date === yesterday ? 1 : date >= week ? 2 : 3;
    groups[index].items.push({ ...item, unread });
  }
  const label = "mb-1.5 block text-xs font-medium text-muted";
  const markAll = en ? "Mark all as read" : "Tandai semua dibaca";
  const visibleGroups = groups.filter(group => group.items.length);
  return <section aria-label={en ? "Notification list" : "Daftar notifikasi"} aria-busy={busy || refreshing}>
    <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <label className="min-w-0 flex-1 lg:min-w-[240px] lg:max-w-lg">
        <span className={label}>{en ? "Search notifications" : "Cari notifikasi"}</span>
        <span className="relative block">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input data-testid="notifications-search-input" type="search" name="q" className={field + " h-10 pl-9 text-sm"} defaultValue={filters.q} maxLength={100}
            placeholder={en ? "Search titles or messages…" : "Cari judul atau pesan…"} onChange={(event) => {
              clearTimeout(timer.current);
              const value = event.currentTarget.value.trim();
              timer.current = setTimeout(() => filter("q", value), 300);
            }} />
        </span>
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="notifications-filter" className={label}>Filter</label>
          <SingleSelect id="notifications-filter" data-testid="notifications-filter-select" aria-label="Filter" variant="surface" className="block" value={type} onValueChange={changeType}>
            <option value="">{en ? "All" : "Semua"}</option>
            <option value="unread">{en ? "Unread" : "Belum dibaca"}</option>
            <option value="registration">{en ? "Account registrations" : "Pendaftaran Akun"}</option>
            <option value="feedback">Feedback</option>
            <option value="ad_request">{en ? "Advertising inquiries" : "Pengajuan Iklan"}</option>
            <option value="comment">{en ? "Comments" : "Komentar"}</option>
            <option value="security">{en ? "Security & Audit" : "Keamanan & Audit"}</option>
          </SingleSelect>
        </div>
        <Button data-testid="notifications-mark-all-button" variant="outline" className={collectionToolbarOutline} aria-label={markAll} disabled={busy || marking || !unreadCount}
          onClick={() => {
            if (type === "unread") tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
            void mark();
          }}>
          <CheckCheck size={16} aria-hidden="true" />{en ? markAll : "Tandai Semua Dibaca"}
        </Button>
        <DataPopup label={en ? "Notification actions" : "Aksi notifikasi"} triggerClass={collectionToolbarOutline}
          disabled={busy || marking} testId="notifications-actions-menu">{(close) => <Button variant="ghost" onClick={() => {
            close();
            confirmDelete({
              description: en ? "Hide all notifications you have read?" : "Sembunyikan seluruh notifikasi yang sudah Anda baca?",
              onConfirm: () => void hideRead(),
            });
          }}><Icon name="trash" />{en ? "Hide read notifications" : "Hapus yang sudah dibaca"}</Button>}</DataPopup>
      </div>
    </div>
    <div ref={tabs} className="mt-5">
      <SegmentedTabs group="notifications" label={en ? "Notification categories" : "Kategori notifikasi"} value={activeTab}
        items={categories} />
    </div>
    <div className="mt-6">
      <TabPanel group="notifications" value={activeTab} ready={!refreshing}>
        {(message || missing) && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-[var(--color-danger)]" : "text-sm text-muted"}>
          {message || detailMissing}
        </p>}
        <LoadState refreshing={refreshing || busy} empty={!visibleGroups.length
          ? (en ? "No notifications match these filters." : "Tidak ada notifikasi untuk filter ini.") : undefined}>
          <div className="space-y-6">
            {visibleGroups.map(group => <section key={group.title} className="space-y-2">
              <h2 className="text-sm font-semibold text-muted">{group.title}</h2>
              <ul className="divide-y divide-rule rounded-panel border border-rule bg-card [&>li:first-child]:rounded-t-panel [&>li:last-child]:rounded-b-panel">
                {group.items.map(item => <NotificationItem key={item.id} item={item} english={en} referenceTime={now}
                  marking={busy || marking} onMark={item => void read(item)} onOpen={item => void read(item, true)} />)}
              </ul>
            </section>)}
          </div>
        </LoadState>
      </TabPanel>
    </div>
    {confirmation}
  </section>;
}
