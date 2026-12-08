"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { NotificationFeed } from "@/lib/dashboard-notifications";
import { request } from "../client";

const endpoint = "/api/admin/notifications";

export function notificationPage(unread = false, before?: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ unread: String(unread) });
  if (before) params.set("before", before);
  return fetch(endpoint + "?" + params, { signal }).then((response) => {
    if (!response.ok) throw new Error("Notifikasi gagal dimuat.");
    return response.json() as Promise<NotificationFeed>;
  });
}

type State = {
  feed?: NotificationFeed;
  error: string;
  refresh: () => Promise<void>;
  mark: (id?: string, unread?: boolean) => Promise<boolean>;
};
const Notifications = createContext<State | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [feed, setFeed] = useState<NotificationFeed>();
  const [error, setError] = useState("");
  const refreshRequest = useRef<AbortController>(null);

  const refresh = useCallback(async () => {
    refreshRequest.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    refreshRequest.current = controller;
    try {
      const result = await notificationPage(false, undefined, signal);
      if (!signal.aborted) {
        setFeed(result);
        setError("");
      }
    } catch {
      if (!signal.aborted) setError("Notifikasi gagal dimuat.");
    }
  }, []);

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

  async function mark(id?: string, unread = false) {
    refreshRequest.current?.abort();
    setFeed((previous) => {
      if (!previous) return previous;
      const item = previous.items.find((item) => item.id === id);
      return {
        ...previous,
        unread: id ? Math.max(0, previous.unread - Number(item?.unread ?? unread)) : 0,
        items: previous.items.map((item) => !id || item.id === id ? { ...item, unread: false } : item),
      };
    });
    try {
      await request(endpoint, "PATCH", id ? { id } : { all: true });
    } catch {
      await refresh();
      setError("Status notifikasi gagal diperbarui.");
      return false;
    }
    void refresh();
    return true;
  }

  return <Notifications.Provider value={{ feed, error, refresh, mark }}>{children}</Notifications.Provider>;
}

export function useNotifications() {
  const state = useContext(Notifications);
  if (!state) throw new Error("NotificationProvider is required.");
  return state;
}
