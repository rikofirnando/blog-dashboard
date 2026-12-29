"use client";

import {
  Bell, CalendarClock, ChartColumn, ChevronDown, FileInput, FileOutput, FileText, History,
  Images, Inbox, LayoutDashboard, Megaphone, MessageCircle, MessagesSquare, PackageOpen, Settings, Tags, Users,
} from "lucide-react";
import { Tooltip } from "./ui/feedback";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type AdminAccess = {
  resources: boolean; manage: boolean; settings: boolean; ads: boolean; scheduler: boolean;
  audit: boolean; canImport: boolean; comments: boolean; feedback: boolean; feedbackCount: number;
  notificationCount: number; pending: number; createPost: boolean; uploadMedia: boolean;
};

export function adminNavigation(access: AdminAccess) {
  const groups = [
    ["overview", "Ringkasan", "Overview", [
      ["/admin", "Dashboard", "Dashboard", LayoutDashboard, true],
      ["/admin/stats", "Statistik", "Statistics", ChartColumn, true],
      ["/admin/notifications", "Notifikasi", "Notifications", Bell, true],
    ]],
    ["content", "Konten", "Content", [
      ["/admin/posts", "Artikel", "Articles", FileText, true],
      ["/admin/media", "Media", "Media", Images, true],
      ["/admin/taxonomy", "Taksonomi", "Taxonomy", Tags, true],
      ["/admin/downloads", "Unduhan", "Downloads", PackageOpen, access.resources, "admin-downloads-link"],
      ["/admin/interviews", "Interview", "Interview", MessagesSquare, access.resources, "admin-interviews-link"],
    ]],
    ["engagement", "Interaksi", "Engagement", [
      ["/admin/comments", "Komentar", "Comments", MessageCircle, access.comments],
      ["/admin/feedback", "Feedback", "Feedback", Inbox, access.feedback],
    ]],
    ["distribution", "Distribusi", "Distribution", [
      ["/admin/scheduler", "Scheduler", "Scheduler", CalendarClock, access.scheduler],
      ["/admin/ads", "Iklan", "Ads", Megaphone, access.ads],
    ]],
    ["data", "Data", "Data", [
      ["/admin/import", "Import", "Import", FileInput, access.canImport],
      ["/admin/export", "Export", "Export", FileOutput, true],
    ]],
    ["system", "Sistem", "System", [
      ["/admin/users", "Pengguna", "Users", Users, access.manage],
      ["/admin/settings", "Pengaturan", "Settings", Settings, access.settings],
      ["/admin/audit", "Audit", "Audit", History, access.audit],
    ]],
  ] as const;

  return groups.flatMap(([id, label, english, entries]) => {
    const links = entries.filter(([, , , , allowed]) => allowed)
      .map(([href, text, en, Icon, , testId]) => ({ href, text, en, Icon, testId }));
    return links.length ? [{ id, label, english, links }] : [];
  });
}

export function isAdminLocation(path: string, href: string) {
  if (path === "/dashboard/notifikasi") path = "/admin/notifications";
  return path === href || (href !== "/admin" && path.startsWith(href + "/"));
}

export function AdminNavigation({ access, english, onNavigate, unread, compact = false }: {
  access: AdminAccess; english: boolean; onNavigate?: () => void; unread: number; compact?: boolean;
}) {
  const path = usePathname();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  return <nav aria-label={english ? "Administration" : "Administrasi"} className="dashboard-navigation">
    {adminNavigation(access).map(({ id, label, english: en, links }) => {
      const activeGroup = links.some(({ href }) => isAdminLocation(path, href));
      const open = compact || activeGroup || !closed.has(id);
      const groupLabel = english ? en : label;
      return <div key={id} className="dashboard-nav-group">
        {!compact && <button type="button" data-testid={`admin-${id}-toggle`} className="dashboard-nav-group-toggle" aria-expanded={open}
          aria-disabled={activeGroup || undefined} onClick={() => {
            if (activeGroup) return;
            setClosed((previous) => {
              const next = new Set(previous);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}>{groupLabel}<ChevronDown aria-hidden size={14} /></button>}
        {open && <ul aria-label={groupLabel}>
          {links.map(({ href, text, en, Icon, testId }) => {
            const name = english ? en : text;
            // Feed unread is per account; the other badges measure actionable queue entries.
            const count = href === "/admin/notifications" ? unread : href === "/admin/feedback" ? access.feedbackCount : href === "/admin/comments" ? access.pending : 0;
            const status = href === "/admin/notifications" ? (english ? `${count} unread` : `${count} belum dibaca`)
              : href === "/admin/comments" ? (english ? `${count} awaiting moderation` : `${count} menunggu moderasi`)
              : (english ? `${count} unhandled` : `${count} belum ditangani`);
            const accessibleName = count ? `${name} · ${status}` : name;
            const showsCount = ["/admin/notifications", "/admin/comments", "/admin/feedback"].some(route => route === href);
            const link = <Link href={href} className="dashboard-nav-link" data-testid={testId}
                aria-current={isAdminLocation(path, href) ? "page" : undefined}
                aria-label={compact || showsCount ? accessibleName : undefined} onClick={onNavigate}>
                <Icon aria-hidden size={18} strokeWidth={1.75} />
                <span className={compact ? "sr-only" : "truncate"}>{name}</span>
                {showsCount && <span className="dashboard-nav-count notification-count tabular-nums" data-empty={count === 0}
                  aria-hidden="true"><span key={count}>{count > 99 ? "99+" : count}</span></span>}
              </Link>;
            return <li key={href}>{compact ? <Tooltip label={accessibleName}>{link}</Tooltip> : link}</li>;
          })}
        </ul>}
      </div>;
    })}
  </nav>;
}
