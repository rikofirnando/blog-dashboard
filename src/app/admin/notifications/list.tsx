"use client";

import { Check, CheckCheck, ChevronDown, CircleDot, Ellipsis, Layers, Megaphone, MessageSquare, MessageSquareText, Search, Send, ShieldCheck, SlidersHorizontal, UserPlus } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { groupConsecutiveComments, notificationDay, notificationDays, notificationTime, type DashboardNotification, type NotificationPageFilters } from "@/lib/dashboard-notifications";
import { field, request } from "../client";
import { useConfirmDelete } from "../confirm-delete";
import { collectionToolbarButton, collectionToolbarOutline, DataPopup } from "../data-controls";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { LoadState, toast } from "../ui/feedback";
import { useDashboardEnglish } from "../language";
import { NotificationItem, notificationIconButton, notificationSurface } from "./item";
import { useUndoDelete } from "../undo-delete";
import { useNotifications } from "./state";

export function NotificationList({ items, filters, missing, now }: {
  now: number;
  items: DashboardNotification[]; filters: NotificationPageFilters; missing: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const en = useDashboardEnglish();
  const [refreshing, navigate] = useTransition();
  const [reconciling, reconcile] = useTransition();
  const [failed, setFailed] = useState(false);
  const { unreadCount, isUnread, marking, mark, refresh } = useNotifications();
  const [busy, setBusy] = useState(false);
  const undo = useUndoDelete();
  const search = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const tabs = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { confirmDelete, confirmation } = useConfirmDelete();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (search.current && document.activeElement !== search.current) search.current.value = filters.q ?? "";
  }, [filters.q]);

  function update(changes: Record<string, string>) {
    clearTimeout(timer.current);
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    navigate(() => router.replace(path + "?" + params, { scroll: false }));
  }

  function changeType(value: string) {
    update({
      q: search.current?.value.trim() ?? "",
      type: value === "unread" ? "" : value,
      unread: value === "unread" ? "true" : "",
    });
  }

  function applyFilters(sort: string, days: string) {
    update({ sort: sort === "oldest" ? sort : "", days, q: search.current?.value.trim() ?? "" });
  }

  async function hideRead() {
    setBusy(true);
    setFailed(false);
    setMessage("");
    try {
      await request("/api/admin/notifications", "PATCH", { hideRead: true });
      void refresh();
      reconcile(() => router.refresh());
      toast({ message: en ? "Read notifications hidden." : "Notifikasi yang sudah dibaca disembunyikan." });
    } catch {
      setFailed(true);
      setMessage(en ? "Could not hide notifications. Try again." : "Notifikasi gagal disembunyikan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const type = filters.unread === "true" ? "unread" : filters.type ?? "";
  const categories = [
    { id: "", icon: Layers, label: en ? "All" : "Semua", onSelect: () => changeType("") },
    { id: "unread", icon: CircleDot, label: en ? "Unread" : "Belum dibaca", count: unreadCount, onSelect: () => changeType("unread") },
    { id: "comment", icon: MessageSquare, label: en ? "Comments" : "Komentar", onSelect: () => changeType("comment") },
    { id: "feedback", icon: MessageSquareText, label: "Feedback", onSelect: () => changeType("feedback") },
    { id: "security", icon: ShieldCheck, label: en ? "Security & Audit" : "Keamanan & Audit", onSelect: () => changeType("security") },
    { id: "publication", icon: Send, label: en ? "Publication" : "Publikasi", onSelect: () => changeType("publication") },
    { id: "registration", icon: UserPlus, label: en ? "Registration" : "Pendaftaran", onSelect: () => changeType("registration") },
    { id: "ad_request", icon: Megaphone, label: en ? "Advertising" : "Pengajuan iklan", onSelect: () => changeType("ad_request") },
  ];
  const activeTab = type;
  const detailMissing = en ? "Notification details are unavailable." : "Detail notifikasi ini sudah tidak tersedia.";

  async function read(item: DashboardNotification, open = false) {
    if (busy || undo.waiting) return;
    if (item.unread) {
      if (type === "unread" && document.activeElement?.closest("li[data-unread]")) {
        tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
      }
      if (!await mark([item])) return;
    }
    if (open) {
      setFailed(false);
      if (item.missing) setMessage(detailMissing);
      else router.push(item.href);
    }
  }

  const day = notificationDay;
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
  const oldestFirst = filters.sort === "oldest";
  const activeFilters = oldestFirst || Boolean(filters.days);
  const older = groups.pop()!;
  const monthLabel = new Intl.DateTimeFormat(en ? "en-GB" : "id-ID", {
    month: "long", year: "numeric", timeZone: "Asia/Jakarta",
  });
  const months = new Map<string, DashboardNotification[]>();
  for (const item of older.items) {
    const month = monthLabel.format(new Date(item.createdAt));
    const entries = months.get(month);
    if (entries) entries.push(item);
    else months.set(month, [item]);
  }
  const olderGroups = Array.from(months, ([month, items]) => ({ title: `${older.title} · ${month}`, items }));
  const visibleGroups = (oldestFirst ? [...olderGroups, ...groups.reverse()] : [...groups, ...olderGroups])
    .filter(group => group.items.length);
  const hidingRead = busy || undo.waiting || reconciling;
  const locked = hidingRead || marking;

  function reset() {
    clearTimeout(timer.current);
    if (search.current) search.current.value = "";
    tabs.current?.querySelector<HTMLElement>('[role="tab"]')?.focus();
    navigate(() => router.replace(path, { scroll: false }));
  }

  function renderItem(item: DashboardNotification) {
    return <NotificationItem key={item.id} item={item} english={en} referenceTime={now}
      marking={locked} onMark={item => void read(item)} onOpen={item => void read(item, true)} />;
  }
  return <section aria-label={en ? "Notification list" : "Daftar notifikasi"} aria-busy={busy || refreshing || reconciling}>
    <div data-tour="notifications-filters" className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <label className="min-w-0 flex-1 lg:min-w-[240px] lg:max-w-lg">
        <span className={label}>{en ? "Search notifications" : "Cari notifikasi"}</span>
        <span className="relative block">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input ref={search} data-testid="notifications-search-input" type="search" name="q" className={field + " h-10 pl-9 text-sm"} defaultValue={filters.q} maxLength={100}
            placeholder={en ? "Search titles or messages…" : "Cari judul atau pesan…"} onChange={(event) => {
              clearTimeout(timer.current);
              const value = event.currentTarget.value.trim();
              timer.current = setTimeout(() => update({ q: value }), 300);
            }} />
        </span>
      </label>
      <div className="flex flex-wrap items-end gap-2 sm:gap-3">
        <DataPopup label="Filter" icon={SlidersHorizontal} triggerClass={collectionToolbarOutline}
          indicator={activeFilters ? (en ? "Filters active" : "Filter aktif") : undefined}
          sheet fitContent testId="notifications-filter-button">{close =>
            <form key={`${filters.sort ?? ""}:${filters.days ?? ""}`} className="space-y-3" onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              applyFilters(String(data.get("sort") ?? ""), String(data.get("days") ?? ""));
              close();
            }}>
              {[
                { name: "sort", title: en ? "Sort" : "Urutkan", current: filters.sort ?? "newest", options: [
                  ["newest", en ? "Newest" : "Terbaru"], ["oldest", en ? "Oldest" : "Terlama"],
                ] },
                { name: "days", title: en ? "Date range" : "Rentang waktu", current: filters.days ?? "", options: [
                  ["", en ? "All time" : "Semua waktu"],
                  ...notificationDays.map(days => [days, en ? `Last ${days} days` : `${days} hari yang lalu`]),
                ] },
              ].map(({ name, title, current, options }) => <fieldset key={name}>
                <legend className={label}>{title}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {options.map(([value, text]) => <label key={value} className="cursor-pointer">
                    <input type="radio" name={name} value={value} defaultChecked={current === value} className="peer sr-only" />
                    <span className="inline-flex rounded-lg border border-rule px-2.5 py-1.5 peer-checked:border-accent peer-checked:bg-paper peer-checked:text-accent peer-focus-visible:outline-focus">
                      {text}
                    </span>
                  </label>)}
                </div>
              </fieldset>)}
              <div className="flex justify-end gap-2 border-t border-rule pt-3">
                <Button variant="ghost" onClick={() => { applyFilters("", ""); close(); }}>{en ? "Reset filters" : "Reset filter"}</Button>
                <Button type="submit">{en ? "Apply" : "Terapkan"}</Button>
              </div>
            </form>}
        </DataPopup>
        <Button data-tour="notifications-mark-all" className={collectionToolbarButton} data-testid="notifications-mark-all-button" variant={unreadCount ? "default" : "outline"} aria-label={markAll} disabled={locked || !unreadCount}
          onClick={() => {
            if (type === "unread") tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
            void mark();
          }}>
          <CheckCheck size={16} aria-hidden="true" />{markAll}
        </Button>
        <DataPopup label={en ? "Manage notification history" : "Kelola riwayat notifikasi"} triggerClass={collectionToolbarOutline}
          triggerContent={<Ellipsis size={18} aria-hidden="true" />} disabled={locked} testId="notifications-actions-menu">{(close) => <Button variant="ghost" onClick={() => {
            close();
            confirmDelete({
              description: en ? "Hide all notifications you have read?" : "Sembunyikan seluruh notifikasi yang sudah Anda baca?",
              onConfirm: () => undo.queue(en ? "Hiding read notifications…" : "Menyembunyikan notifikasi yang sudah dibaca…", () => void hideRead()),
            });
          }}><Icon name="trash" />{en ? "Hide read notifications" : "Sembunyikan yang sudah dibaca"}</Button>}</DataPopup>
      </div>
    </div>
    <div ref={tabs} className="mt-5">
      <SegmentedTabs data-tour="notifications-tabs" group="notifications" label={en ? "Notification categories" : "Kategori notifikasi"} value={activeTab}
        items={categories} />
    </div>
    <div className="mt-6">
      <TabPanel group="notifications" value={activeTab} ready={!refreshing}>
        {(message || missing) && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-[var(--color-danger)]" : "text-sm text-muted"}>
          {message || detailMissing}
        </p>}
        <LoadState refreshing={refreshing || busy} action={!visibleGroups.length && (type || filters.q || activeFilters)
          ? <Button variant="outline" onClick={reset}>{en ? "Reset filters" : "Reset filter"}</Button> : undefined} empty={!visibleGroups.length
          ? (en ? "No notifications match these filters." : "Tidak ada notifikasi untuk filter ini.") : undefined}>
          <div className="space-y-6" data-hiding-read={hidingRead || undefined}>
            {visibleGroups.map(group => <section key={group.title} className="space-y-2">
              <h2 className="text-sm font-semibold text-muted">{group.title}</h2>
              <ul className="divide-y divide-rule rounded-panel border border-rule bg-card [&>li:first-child]:rounded-t-panel [&>li:last-child]:rounded-b-panel">
                {groupConsecutiveComments(group.items).map(cluster => {
                  const first = cluster[0];
                  if (cluster.length === 1) return renderItem(first);
                  const time = notificationTime(first.createdAt, now, en);
                  const unread = cluster.some(item => item.unread);
                  const description = first.kind === "pending"
                    ? (en ? "comments awaiting moderation in" : "komentar menunggu moderasi di")
                    : (en ? "new comments in" : "komentar baru di");
                  const groupLabel = en ? "Mark group as read" : "Tandai grup dibaca";
                  return <li data-tour="notifications-item" key={first.id} data-unread={unread} className={`border-l-[3px] motion-safe:transition-colors ${notificationSurface(unread)}`}>
                    <details className="group/comment relative">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-lg px-2 pr-12 text-sm focus-visible:outline-focus sm:pl-3 [&::-webkit-details-marker]:hidden">
                        <ChevronDown size={16} aria-hidden className="shrink-0 group-open/comment:rotate-180 motion-safe:transition-transform" />
                        <span className="min-w-0 flex-1 truncate font-semibold" title={first.title}>
                          {cluster.length} {description} {first.title}
                        </span>
                        {unread && <span className="size-2 shrink-0 rounded-full bg-accent"><span className="sr-only">{en ? "Unread" : "Belum dibaca"}</span></span>}
                        <time className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted" dateTime={first.createdAt} title={time.title}>{time.label}</time>
                      </summary>
                      {unread && <button type="button" title={groupLabel} aria-label={groupLabel} disabled={locked}
                        className={`absolute right-2 top-1.5 ${notificationIconButton}`} onClick={event => {
                          const focus = type === "unread" ? tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]')
                            : event.currentTarget.parentElement?.querySelector("summary");
                          focus?.focus();
                          void mark(cluster);
                        }}><Check size={16} aria-hidden /></button>}
                      <ul className="ml-3 divide-y divide-rule border-t border-rule bg-card sm:ml-7">
                        {cluster.map(renderItem)}
                      </ul>
                    </details>
                  </li>;
                })}
              </ul>
            </section>)}
          </div>
        </LoadState>
      </TabPanel>
    </div>
    {confirmation}
    {undo.toast}
  </section>;
}
