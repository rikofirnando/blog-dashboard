"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { DashboardNotification, NotificationFeed } from "@/lib/dashboard-notifications";
import { request } from "../client";
import { useDashboardEnglish } from "../language";
import { toast } from "../ui/feedback";

const endpoint = "/api/admin/notifications";
type ReadChange = { id?: string; decrement: number };

function isUnread(item: DashboardNotification, change?: ReadChange) {
  return item.unread && (!change || (change.id !== undefined && change.id !== item.id));
}

type State = {
  feed?: NotificationFeed;
  unreadCount: number;
  marking: boolean;
  error: string;
  isUnread: (item: DashboardNotification) => boolean;
  refresh: () => Promise<void>;
  mark: (id?: string) => Promise<boolean>;
};
const Notifications = createContext<State | null>(null);

export function NotificationProvider({ children, initialUnread }: { children: ReactNode; initialUnread: number }) {
  const router = useRouter();
  const en = useDashboardEnglish();
  const [feed, setFeed] = useState<NotificationFeed>();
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
      const response = await fetch(endpoint + "?limit=5", { signal });
      if (!response.ok) throw new Error();
      const result: NotificationFeed = await response.json();
      if (!signal.aborted) {
        setFeed(result);
        setError("");
      }
    } catch {
      if (!signal.aborted) setError(en ? "Unable to load notifications." : "Notifikasi gagal dimuat.");
    }
  }, [en]);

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

  async function mark(id?: string) {
    if (writing.current || change) return false;
    writing.current = true;
    refreshRequest.current?.abort();
    const next = { id, decrement: Number(feed?.items.find(item => item.id === id)?.unread ?? true) };
    setChange(next);

    try {
      await request(endpoint, "PATCH", id ? { id } : { all: true });
    } catch {
      setChange(undefined);
      toast({ error: true, message: en ? "Could not update notifications. Try again."
        : "Status notifikasi gagal diperbarui. Coba lagi." });
      return false;
    }

    // Reconcile the server-rendered list and pagination before dropping its optimistic overlay.
    startTransition(() => {
      setFeed(previous => previous && {
        ...previous,
        unread: id ? Math.max(0, previous.unread - next.decrement) : 0,
        items: previous.items.map(item => ({ ...item, unread: isUnread(item, next) })),
      });
      router.refresh();
      setChange(undefined);
    });
    return true;
  }

  const count = feed?.unread ?? initialUnread;
  return <Notifications.Provider value={{
    feed: feed && change ? { ...feed, items: feed.items.map(item => ({ ...item, unread: isUnread(item, change) })) } : feed,
    unreadCount: !change ? count : change.id ? Math.max(0, count - change.decrement) : 0,
    isUnread: item => isUnread(item, change),
    marking: Boolean(change),
    error, refresh, mark,
  }}>{children}</Notifications.Provider>;
}

export function useNotifications() {
  const state = useContext(Notifications);
  if (!state) throw new Error("NotificationProvider is required.");
  return state;
}
