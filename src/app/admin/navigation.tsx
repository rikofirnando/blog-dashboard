"use client";

import { Icon, type IconName } from "@/components/ui/icon";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Access = { manage: boolean; settings: boolean; ads: boolean; scheduler: boolean; audit: boolean; canImport: boolean; comments: boolean; feedback: boolean; feedbackCount: number; notificationCount: number };

export function AdminNavigation({ access, english, onNavigate, unread }: { access: Access; english: boolean; onNavigate?: () => void; unread: number }) {
  const path = usePathname();
  const links = [
    ["/admin", "Dashboard", "Dashboard", "grid", true],
    ["/admin/stats", "Stats", "Stats", "chart", true],
    ["/admin/notifications", "Notifikasi", "Notifications", "bell", true],
    ["/admin/posts", "Artikel", "Articles", "articles", true],
    ["/admin/media", "Media", "Media", "image", true],
    ["/admin/taxonomy", "Taksonomi", "Taxonomy", "folder", true],
    ["/admin/comments", "Komentar", "Comments", "comment", access.comments],
    ["/admin/feedback", "Feedback", "Feedback", "mail", access.feedback],
    ["/admin/import", "Import", "Import", "download", access.canImport],
    ["/admin/export", "Export", "Export", "publish", true],
    ["/admin/scheduler", "Scheduler", "Scheduler", "calendar", access.scheduler],
    ["/admin/ads", "Iklan", "Ads", "image", access.ads],
    ["/admin/settings", "Pengaturan", "Settings", "settings", access.settings],
    ["/admin/audit", "Audit", "Audit", "history", access.audit],
    ["/admin/users", "Pengguna", "Users", "person", access.manage],
  ] as const satisfies readonly (readonly [string, string, string, IconName, boolean])[];
  return <nav aria-label={english ? "Administration" : "Administrasi"} className="grid min-w-0 content-start gap-1">
    {links.filter(([, , , , allowed]) => allowed).map(([href, id, en, icon]) => {
      const active = href === "/admin" ? path === href : path === href || path.startsWith(href + "/");
      return <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={onNavigate}
        className={`flex min-h-10 items-center gap-3 rounded-lg border-l-2 px-3 py-1.5 text-sm font-semibold hover:bg-[var(--color-hover)] hover:text-accent focus-visible:outline-focus ${active ? "border-accent bg-[var(--color-hover)] text-accent" : "border-transparent text-muted"}`}>
        <Icon name={icon} />{english ? en : id}
        {href === "/admin/notifications" && unread > 0 && <span aria-label={english ? `${unread} unread` : `${unread} belum dibaca`}
          className="ml-auto rounded-full bg-accent px-2 text-xs text-[var(--color-on-accent)]">{unread > 99 ? "99+" : unread}</span>}
        {href === "/admin/feedback" && access.feedbackCount > 0 && <span className="ml-auto rounded-full bg-accent px-2 text-xs text-[var(--color-on-accent)]">{access.feedbackCount}</span>}
      </Link>;
    })}
  </nav>;
}
