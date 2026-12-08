"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { NotificationFeed } from "@/lib/dashboard-notifications";
import { NotificationItem } from "./item";
import { notificationPage, useNotifications } from "./state";

export function NotificationList() {
  const { feed, error, mark } = useNotifications();
  const [unread, setUnread] = useState(false);
  const [marking, setMarking] = useState(false);
  const [reset, setReset] = useState(0);

  async function markRead(id?: string) {
    setMarking(true);
    const succeeded = await mark(id, Boolean(id));
    if (succeeded && !id) setReset((value) => value + 1);
    setMarking(false);
    return succeeded;
  }

  return <section aria-label="Daftar notifikasi" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="Filter notifikasi" className="inline-flex gap-0.5 rounded-full border border-rule bg-paper p-0.5">
        {[false, true].map((value) => <Button key={String(value)} variant="ghost" aria-pressed={unread === value}
          className={`rounded-full ${unread === value ? "bg-card text-accent shadow-sm" : "text-muted"}`} onClick={() => setUnread(value)}>
          {value ? "Belum dibaca" : "Semua"}
        </Button>)}
      </div>
      <Button variant="outline" className="rounded-full" disabled={!feed?.unread || marking} onClick={() => void markRead()}>
        Tandai semua sudah dibaca
      </Button>
    </div>
    {error && <p role="alert" className="text-muted">{error}</p>}
    <Entries key={`${unread}-${reset}`} unread={unread} feed={feed} marking={marking} markRead={markRead} />
  </section>;
}

function Entries({ unread, feed, marking, markRead }: {
  unread: boolean; feed?: NotificationFeed; marking: boolean; markRead: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [filtered, setFiltered] = useState<NotificationFeed>();
  const [older, setOlder] = useState<NotificationFeed>();
  const [marked, setMarked] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = unread ? filtered : feed;
  const unseen = feed?.unread;

  useEffect(() => {
    if (!unread) return;
    const controller = new AbortController();
    notificationPage(true, undefined, controller.signal).then(setFiltered).catch(() => {
      if (!controller.signal.aborted) setError("Notifikasi gagal dimuat.");
    });
    return () => controller.abort();
  }, [unread, unseen]);

  async function loadMore() {
    const cursor = (older ?? latest)?.next;
    if (!cursor) return;
    setBusy(true);
    setError("");
    try {
      const result = await notificationPage(unread, cursor);
      setOlder({ ...result, items: [...(older?.items ?? []), ...result.items] });
    } catch {
      setError("Notifikasi gagal dimuat.");
    } finally {
      setBusy(false);
    }
  }

  async function markItem(id: string) {
    setMarked((current) => new Set([...current, id]));
    if (await markRead(id)) return true;
    setMarked((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    return false;
  }

  const items = [...new Map([...(older?.items ?? []), ...(latest?.items ?? [])].map((item) => [item.id, item])).values()]
    .filter((item) => !unread || !marked.has(item.id))
    .map((item) => marked.has(item.id) ? { ...item, unread: false } : item)
    .sort((a, b) => BigInt(a.id) < BigInt(b.id) ? 1 : -1);
  return <>
    {error && <p role="alert" className="text-muted">{error}</p>}
    {latest ? items.length ? <ul className="divide-y divide-rule overflow-hidden rounded-card border border-rule bg-card">
      {items.map((item) => <li key={item.id} className={`flex flex-col items-start gap-1 p-2 sm:flex-row sm:items-center ${item.unread ? "bg-[color-mix(in_srgb,var(--color-accent)_8%,var(--color-card))]" : ""}`}>
        <Link href={item.href} prefetch={false} onClick={(event) => {
          if (!item.unread || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          event.preventDefault();
          if (!marking) void markItem(item.id).then(() => router.push(item.href));
        }} className="min-w-0 w-full flex-1 rounded-lg p-2 text-left hover:bg-[var(--color-hover)] focus-visible:outline-focus">
          <NotificationItem item={item} />
        </Link>
        {item.unread ? <Button variant="outline" className="ml-[3.75rem] shrink-0 rounded-full text-xs text-accent sm:ml-0"
          disabled={marking} onClick={(event) => { event.stopPropagation(); void markItem(item.id); }}><Icon name="check" />Tandai dibaca</Button>
          : <span className="ml-[3.75rem] shrink-0 px-3 py-1 text-xs text-muted sm:ml-0">Sudah dibaca</span>}
      </li>)}
    </ul> : <p className="rounded-card border border-rule bg-card p-6 text-muted">
      {unread ? "Tidak ada notifikasi yang belum dibaca." : "Belum ada notifikasi."}
    </p> : !error && <p role="status" className="text-muted">Memuat notifikasi…</p>}
    {(older ?? latest)?.next && <Button variant="outline" disabled={busy || marking} onClick={() => void loadMore()}>Muat lagi</Button>}
  </>;
}
