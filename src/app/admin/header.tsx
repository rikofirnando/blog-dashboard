"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ThemeToggle } from "../(public)/theme-toggle";
import { Avatar } from "./avatar";
import { request } from "./client";
import { DataPopup } from "./data-controls";
import { AdminNavigation } from "./navigation";
import { NotificationItem } from "./notifications/item";
import { EditProfileModal, type EditableProfile } from "./profile/edit-modal";
import { useNotifications } from "./notifications/state";

const descriptions: Record<string, readonly [string, string]> = {
  Dashboard: ["Pantau ringkasan blog dan aktivitas terbaru.", "Review the blog and recent activity."],
  "Tulis artikel": ["Tulis dan pratinjau artikel sebelum terbit.", "Write and preview articles before publishing."],
  "Editor artikel": ["Edit isi, pengaturan, dan publikasi artikel.", "Edit content, settings, and publication."],
  Stats: ["Telusuri aktivitas publikasi per tahun, bulan, atau tanggal.", "Explore publication activity by year, month, or date."],
  Iklan: ["Kelola banner, penayangan, dan performa iklan.", "Manage ad banners, delivery, and performance."],
  Pengaturan: ["Kelola identitas dan layanan blog.", "Manage the blog identity and services."],
  "Audit log": ["Tinjau riwayat tindakan administratif.", "Review administrative activity."],
  Pengguna: ["Kelola akun, izin, dan sesi pengguna.", "Manage accounts, permissions, and sessions."],
  Artikel: ["Cari, tulis, dan kelola publikasi artikel.", "Find, write, and manage articles."],
  "Pustaka media": ["Unggah, cari, dan kelola gambar, video, serta berkas artikel.", "Upload, find, and manage article images, videos, and files."],
  Taksonomi: ["Atur kategori, tag, dan seri untuk mengelompokkan artikel.", "Organize articles with categories, tags, and series."],
  "Moderasi komentar": ["Tinjau komentar pembaca, balas, dan atur penyaringan spam.", "Review reader comments, reply, and manage spam filtering."],
  Import: ["Buat draf dari Notion atau Markdown dan tinjau riwayat impor.", "Create drafts from Notion or Markdown and review import history."],
  Export: ["Unduh artikel dalam format Markdown, HTML, atau PDF.", "Download articles as Markdown, HTML, or PDF."],
  Scheduler: ["Atur jadwal publikasi dan posting sosial, lalu pantau antrean.", "Schedule articles and social posts, then track the queue."],
};

const localeKey = "riko-dashboard-language";
const localeEvent = "riko-dashboard-language-change";
const control = "group relative size-10 min-h-0 min-w-0 justify-center rounded-full p-0 text-ink hover:bg-card";
const menuItem = "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-paper focus-visible:outline-focus";

function subscribe(onChange: () => void) {
  window.addEventListener(localeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(localeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getEnglish() {
  try { return localStorage.getItem(localeKey) === "en"; } catch { return false; }
}

export function DashboardHeader({ user, access, title, actions, children }: {
  user: EditableProfile & { email: string };
  access: ComponentProps<typeof AdminNavigation>["access"];
  title: string;
  actions?: ReactNode; children: ReactNode;
}) {
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [editing, setEditing] = useState(false);
  const profileFocus = useRef<HTMLElement | null>(null);
  const english = useSyncExternalStore(subscribe, getEnglish, () => false);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const { feed, error, mark } = useNotifications();
  const unread = feed?.unread ?? access.notificationCount;
  const notifications = english ? "Notifications" : "Notifikasi";
  const profile = english ? "Profile" : "Profil";
  const language = english ? "Language" : "Bahasa";
  const signOut = english ? "Sign out" : "Keluar";

  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await request("/api/auth/logout", "POST");
      window.location.replace("/admin/login");
    } catch {
      setLogoutError(english ? "Unable to sign out. Try again." : "Gagal keluar. Coba lagi.");
      setLoggingOut(false);
    }
  }

  const heading = english ? ({
    Iklan: "Ads", Artikel: "Articles", "Trash artikel": "Trashed articles", "Pustaka Media": "Media library", "Pustaka media": "Media library",
    "Profil saya": "My profile", Notifikasi: "Notifications", Taksonomi: "Taxonomy",
    "Moderasi komentar": "Comment moderation", "Pengaturan situs": "Site settings", Pengguna: "Users",
    "Editor artikel": "Article editor", "Tulis artikel": "Write an article",
  } as Record<string, string>)[title] ?? title : title;

  const info = descriptions[title]?.[Number(english)];
  const brand = <Link href="/admin" className="w-fit font-display text-lg font-bold leading-tight tracking-tight text-accent focus-visible:outline-focus">Blog Dashboard</Link>;
  return <div lang={english ? "en" : "id"} className="dashboard-workspace grid min-w-0 lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[14rem_minmax(0,1fr)]">
    <aside aria-label="Sidebar" className="hidden min-w-0 flex-col gap-4 border-r border-rule bg-card p-3 lg:sticky lg:top-0 lg:flex lg:h-dvh">
      <div className="px-2 pt-2">{brand}</div>
      <div className="min-h-0 flex-1 overflow-y-auto"><AdminNavigation unread={unread} access={access} english={english} /></div>
      <div className="border-t border-rule pt-3">
        <Button variant="ghost" className="w-full justify-start text-[var(--color-danger)]" disabled={loggingOut} onClick={() => void logout()}>
          <Icon name="logout" />{signOut}
        </Button>
        {logoutError && <p role="alert" className="px-2 text-sm">{logoutError}</p>}
      </div>
    </aside>
    <div className="min-w-0 space-y-6 px-4 py-4 sm:px-6 lg:px-6 lg:py-5">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-rule pb-3 lg:gap-3">
        <div className="flex min-w-0 items-center gap-1 lg:hidden">
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Trigger asChild>
            <Button variant="ghost" aria-label={english ? "Open navigation" : "Buka navigasi"} className={control + " shrink-0 lg:hidden"}><Icon name="menu" /></Button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden" />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(18rem,85vw)] flex-col border-r border-rule bg-card p-4 shadow-xl lg:hidden">
              <div className="mb-4 flex items-center justify-between gap-2">
                <Dialog.Title className="font-display text-lg font-bold text-accent">Blog Dashboard</Dialog.Title>
                <Dialog.Close asChild><Button variant="ghost" aria-label={english ? "Close navigation" : "Tutup navigasi"}>×</Button></Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">{english ? "Administration" : "Administrasi"}</Dialog.Description>
              <div className="min-h-0 flex-1 overflow-auto"><AdminNavigation unread={unread} access={access} english={english} onNavigate={() => setDrawer(false)} /></div>
              <Button variant="ghost" className="mt-4 w-full justify-start border-t border-rule text-[var(--color-danger)]"
                disabled={loggingOut} onClick={() => void logout()}><Icon name="logout" />{signOut}</Button>
              {logoutError && <p role="alert" className="px-2 text-sm">{logoutError}</p>}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
          {brand}
        </div>
        <div className="order-last flex w-full min-w-0 items-center gap-2 pt-1 lg:order-none lg:w-auto lg:pt-0">
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{heading}</h1>
          {info && <DataPopup label={english ? "About this page" : "Informasi halaman"} tooltip={info}
            triggerClass={control + " shrink-0 text-accent"} triggerContent={<Icon name="info" />}>{() => <p>{info}</p>}</DataPopup>}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        <DataPopup label={language} triggerContent={<Icon name="globe" />} triggerClass={control}>{(close) => <>
          <h2 className="mb-1 px-3 pt-1 font-bold">{language}</h2>
          {([["id", "Bahasa Indonesia"], ["en", "English"]] as const).map(([locale, label]) => (
            <button key={locale} type="button" lang={locale} aria-pressed={english === (locale === "en")} className={menuItem} onClick={() => {
              try { localStorage.setItem(localeKey, locale); } catch {}
              window.dispatchEvent(new Event(localeEvent));
              close();
            }}>
              <span className="flex-1">{label}</span>
              {english === (locale === "en") && <Icon name="check" small />}
            </button>
          ))}
        </>}</DataPopup>
        <ThemeToggle locale={english ? "en" : "id"} className={`inline-flex shrink-0 items-center focus-visible:outline-focus ${control}`} />
        <DataPopup label={unread ? `${notifications} (${unread})` : notifications} triggerClass={control} triggerContent={<>
          <Icon name="bell" />
          {unread > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-accent px-1 text-[10px] font-bold leading-4 text-[var(--color-on-accent)]">
            {unread > 99 ? "99+" : unread}
          </span>}
        </>}>{(close) => <>
          <h2 className="border-b border-rule px-2 pb-2 text-base font-bold">{notifications}</h2>
          {error && <p role="alert" className="px-2 py-3 text-muted">{english ? "Unable to load notifications." : error}</p>}
          {!error && !feed && <p role="status" className="px-2 py-3 text-muted">{english ? "Loading…" : "Memuat…"}</p>}
          {feed?.items.length === 0 && !error && <p className="px-2 py-4 text-muted">{english ? "No notifications yet." : "Belum ada notifikasi."}</p>}
          {!!feed?.items.length && <ul className="max-h-[50dvh] divide-y divide-rule overflow-auto">
            {feed.items.slice(0, 5).map((item) => <li key={item.id}>
              <button className="block w-full rounded-lg p-2 text-left hover:bg-paper focus-visible:-outline-offset-2 focus-visible:outline-focus"
                type="button" onClick={() => {
                  close();
                  if (item.unread) void mark(item.id, true).then(() => router.push(item.href));
                  else router.push(item.href);
                }}>
                <NotificationItem item={item} english={english} />
              </button>
            </li>)}
          </ul>}
          <Button asChild variant="outline" className="mt-2 w-full rounded-full">
            <Link href="/admin/notifications" onClick={close}>{english ? "View all" : "Lihat semua"}</Link>
          </Button>
        </>}</DataPopup>
        <DataPopup label={profile} triggerClass={control} triggerContent={<Avatar name={user.name} url={user.avatarUrl} className="size-9 text-xs" />}>{(close) => <>
          <div className="mb-2 border-b border-rule px-3 pb-3 pt-1">
            <p className="break-words font-bold">{user.name}</p>
            <p className="break-all text-xs text-muted">{user.email}</p>
          </div>
          <button className={menuItem} type="button" onClick={() => {
            close();
            profileFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setEditing(true);
          }}><Icon name="edit" />{english ? "Edit profile" : "Edit Profil"}</button>
          <Link className={menuItem} href="/admin/profile" onClick={close}><Icon name="person" />{profile}</Link>
          <Link className={menuItem} href="/admin/notifications" onClick={close}><Icon name="bell" />{notifications}</Link>
          <button type="button" className={`${menuItem} text-[var(--color-danger)]`} disabled={loggingOut} onClick={() => void logout()}>
            <Icon name="logout" />{signOut}
          </button>
          {logoutError && <p role="alert" className="px-3 py-1 text-sm">{logoutError}</p>}
        </>}</DataPopup>
        </div>
      </header>
      {actions && <div className="flex flex-wrap justify-end gap-3">{actions}</div>}
      {children}
    </div>
    {editing && <EditProfileModal user={user} close={() => {
      setEditing(false);
      requestAnimationFrame(() => profileFocus.current?.focus());
    }} />}
  </div>;
}
