"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { DashboardNotification, NotificationFeed } from "@/lib/dashboard-notifications";
import { request } from "../client";
import { useDashboardEnglish } from "../language";
import { toast } from "../ui/feedback";

const endpoint = "/api/admin/notifications";
type ReadChange = { ids?: ReadonlySet<string>; decrement: number };

function isUnread(item: DashboardNotification, change?: ReadChange) {
  return item.unread && (!change || change.ids?.has(item.id) === false);
}

type State = {
  feed?: NotificationFeed;
  unreadCount: number;
  marking: boolean;
  error: string;
  isUnread: (item: DashboardNotification) => boolean;
  refresh: () => Promise<void>;
  mark: (items?: DashboardNotification[]) => Promise<boolean>;
  unreadOnly: boolean;
  setUnreadOnly: (value: boolean) => void;
  referenceTime: number;
};
const Notifications = createContext<State | null>(null);

export function NotificationProvider({ children, initialUnread }: { children: ReactNode; initialUnread: number }) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const [snapshot, setSnapshot] = useState<{ feed: NotificationFeed; unreadOnly: boolean; time: number }>();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");
  const [change, setChange] = useState<ReadChange>();
  const [, startTransition] = useTransition();
  const writing = useRef(false);
  const refreshRequest = useRef<AbortController>(null);

  const refresh = useCallback(async () => {
    if (writing.current) return;
    refreshRequest.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    refreshRequest.current = controller;
    try {
      const response = await fetch(endpoint + (unreadOnly ? "?limit=5&unread=true" : "?limit=5"), { signal });
      if (!response.ok) throw new Error();
      const result: NotificationFeed = await response.json();
      if (!signal.aborted) {
        setSnapshot({ feed: result, unreadOnly, time: Date.now() });
        setError("");
      }
    } catch {
      if (!signal.aborted) setError(en ? "Unable to load notifications." : "Notifikasi gagal dimuat.");
    }
  }, [en, unreadOnly]);

  useEffect(() => {
    function update() {
      if (!document.hidden) void refresh();
    }
    update();
    const timer = window.setInterval(update, 20_000);
    window.addEventListener("focus", update);
    return () => {
      refreshRequest.current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, [refresh]);

  useEffect(() => {
    if (!change && writing.current) {
      writing.current = false;
      void refresh();
    }
  }, [change, refresh]);

  async function mark(items?: DashboardNotification[]) {
    if (writing.current || change) return false;
    const ids = items && new Set(items.filter(item => item.unread).map(item => item.id));
    if (ids?.size === 0) return true;
    writing.current = true;
    refreshRequest.current?.abort();
    const next = { ids, decrement: ids?.size ?? 0 };
    setChange(next);

    try {
      await request(endpoint, "PATCH", !ids ? { all: true } : ids.size === 1 ? { id: [...ids][0] } : { ids: [...ids] });
    } catch {
      setChange(undefined);
      toast({ error: true, message: en ? "Could not update notifications. Try again."
        : "Status notifikasi gagal diperbarui. Coba lagi." });
      return false;
    }

    // Reconcile the server-rendered list and pagination before dropping its optimistic overlay.
    startTransition(() => {
      setSnapshot(previous => previous && {
        ...previous,
        feed: {
          ...previous.feed,
          unread: ids ? Math.max(0, previous.feed.unread - next.decrement) : 0,
          items: previous.feed.items.map(item => ({ ...item, unread: isUnread(item, next) })),
        },
      });
      router.refresh();
      setChange(undefined);
    });
    return true;
  }

  const feed = snapshot?.unreadOnly === unreadOnly ? snapshot.feed : undefined;
  const count = snapshot?.feed.unread ?? initialUnread;
  return <Notifications.Provider value={{
    feed: feed ? {
      ...feed,
      items: feed.items.map(item => ({ ...item, unread: isUnread(item, change) }))
        .filter(item => !unreadOnly || item.unread),
    } : undefined,
    unreadCount: !change ? count : change.ids ? Math.max(0, count - change.decrement) : 0,
    isUnread: item => isUnread(item, change),
    marking: Boolean(change),
    error, refresh, mark, unreadOnly, setUnreadOnly, referenceTime: snapshot?.time ?? 0,
  }}>{children}</Notifications.Provider>;
}

export function useNotifications() {
  const state = useContext(Notifications);
  if (!state) throw new Error("NotificationProvider is required.");
  return state;
}
