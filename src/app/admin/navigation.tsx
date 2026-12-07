"use client";

import { DataPopup } from "./data-controls";
import { Icon, type IconName } from "@/components/ui/icon";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Access = { manage: boolean; settings: boolean; audit: boolean; canImport: boolean; comments: boolean };

export function AdminNavigation({ access, english, onNavigate }: { access: Access; english: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const links = [
    ["/admin", "Dashboard", "Dashboard", "grid", true],
    ["/admin/posts", "Artikel", "Articles", "articles", true],
    ["/admin/media", "Media", "Media", "image", true],
    ["/admin/taxonomy", "Taksonomi", "Taxonomy", "folder", true],
    ["/admin/comments", "Komentar", "Comments", "comment", access.comments],
    ["/admin/import", "Import", "Import", "download", access.canImport],
    ["/admin/export", "Export", "Export", "publish", true],
    ["/admin/scheduler", "Scheduler", "Scheduler", "calendar", access.settings],
    ["/admin/ads", "Iklan", "Ads", "image", access.settings],
    ["/admin/settings", "Pengaturan", "Settings", "settings", access.settings],
    ["/admin/audit", "Audit", "Audit", "history", access.audit],
    ["/admin/users", "Pengguna", "Users", "person", access.manage],
  ] as const satisfies readonly (readonly [string, string, string, IconName, boolean])[];
  return <nav aria-label={english ? "Administration" : "Administrasi"} className="grid min-w-0 content-start gap-1">
    {links.filter(([, , , , allowed]) => allowed).map(([href, id, en, icon]) => {
      const active = href === "/admin" ? path === href : path === href || path.startsWith(href + "/");
      const link = <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={onNavigate}
        className={`flex min-h-10 items-center gap-3 rounded-lg border-l-2 px-3 py-1.5 text-sm font-semibold hover:bg-[var(--color-hover)] hover:text-accent focus-visible:outline-focus ${active ? "border-accent bg-[var(--color-hover)] text-accent" : "border-transparent text-muted"}`}>
        <Icon name={icon} />{english ? en : id}
      </Link>;
      if (href !== "/admin/export") return link;
      const info = english ? "Download articles as Markdown, HTML, or PDF." : "Unduh artikel dalam format Markdown, HTML, atau PDF.";
      return <div key={href} className="grid grid-cols-[1fr_auto] items-center">
        {link}
        <DataPopup label={english ? "About Export" : "Informasi Export"} tooltip={info}
          triggerClass="min-h-8 w-8 rounded-full px-0 text-accent" triggerContent={<Icon name="info" />}>{() => <p>{info}</p>}</DataPopup>
      </div>;
    })}
  </nav>;
}
