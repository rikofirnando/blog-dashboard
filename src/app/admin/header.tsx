"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { CheckCheck, Keyboard, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ToastRegion, LoadState, Tooltip } from "./ui/feedback";
import { PageTourProvider, PageTourTrigger } from "./tour/page-tour";
import { NotificationRowsSkeleton } from "./ui/skeleton";
import { Action } from "./ui/controls";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ThemeToggle } from "../(public)/theme-toggle";
import { Avatar } from "./avatar";
import { request } from "./client";
import { DataPopup } from "./data-controls";
import { AdminNavigation, adminNavigation, isAdminLocation, type AdminAccess } from "./navigation";
import { CommandPalette } from "./command-palette";
import { KeyboardShortcuts, dashboardShortcutKeys } from "./keyboard-shortcuts";
import { NotificationItem, notificationIconButton } from "./notifications/item";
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
  Notifikasi: [
    "Pantau komentar, feedback pembaca, keamanan dan audit akun, publikasi terjadwal, pendaftaran, serta pengajuan iklan. Saring berdasarkan kategori, rentang waktu, dan urutan. Tandai satu atau semua notifikasi sebagai dibaca, atau buka halaman terkait dari tiap item.",
    "Track comments, reader feedback, account security and audit events, scheduled publications, registrations, and ad requests. Filter by category, date range, and order. Mark one or all notifications as read, or open the related page from an item.",
  ],
  Scheduler: ["Atur jadwal publikasi dan posting sosial, lalu pantau antrean.", "Schedule articles and social posts, then track the queue."],
};

import { localeKey, localeEvent, useDashboardEnglish } from "./language";
export { useDashboardEnglish } from "./language";

const control = "dashboard-toolbar-icon group relative min-h-0 min-w-0 justify-center p-0 text-ink";
const sidebarKey = "riko-dashboard-sidebar";
const sidebarEvent = "riko-dashboard-sidebar-change";
const menuItem = "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-paper focus-visible:outline-focus";

function subscribe(onChange: () => void) {
  const tablet = window.matchMedia("(max-width: 1279px)");
  tablet.addEventListener("change", onChange);
  window.addEventListener(sidebarEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    tablet.removeEventListener("change", onChange);
    window.removeEventListener(sidebarEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getCompact() {
  let mode;
  try { mode = localStorage.getItem(sidebarKey); } catch {}
  return mode === "compact" || (!mode && window.matchMedia("(max-width: 1279px)").matches);
}

export function DashboardShell(props: Parameters<typeof DashboardHeader>[0]) {
  const path = usePathname();
  if (["/admin/login", "/admin/invite", "/admin/reset-password"].includes(path)) return props.children;
  return <PageTourProvider><DashboardHeader {...props} /></PageTourProvider>;
}

function DashboardHeader({ user, access, children }: {
  user: EditableProfile & { email: string };
  access: AdminAccess;
  children: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const compact = useSyncExternalStore<boolean | null>(subscribe, getCompact, () => null);
  const [compactFallback, setCompactFallback] = useState<boolean>();
  const sidebarCompact = compactFallback ?? compact ?? false;
  const [resizing, setResizing] = useState(false);
  useEffect(() => {
    if (compact !== null) document.querySelector("[data-initial-compact]")?.removeAttribute("data-initial-compact");
  }, [compact]);
  const [scrolled, setScrolled] = useState(false);
  const scrollOrigin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!scrollOrigin.current) return;
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    observer.observe(scrollOrigin.current);
    return () => observer.disconnect();
  }, []);
  const [drawer, setDrawer] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shortcutFocus = useRef<HTMLElement | null>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function showHelp(event: KeyboardEvent) {
      const target = event.target;
      if (event.key !== dashboardShortcutKeys.help || event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey ||
        !(target instanceof HTMLElement) || target.isContentEditable ||
        target.closest("input, textarea, select, [role=textbox], [role=combobox]") ||
        document.querySelector('[role="dialog"][data-state="open"]:not(.dashboard-mobile-sidebar)')) return;
      event.preventDefault();
      document.querySelectorAll<HTMLElement>("[popover]:popover-open").forEach(panel => panel.hidePopover());
      const focused = document.activeElement;
      shortcutFocus.current = drawer ? drawerButton.current : focused instanceof HTMLElement ? focused : null;
      setDrawer(false);
      setShortcutsOpen(true);
    }
    document.addEventListener("keydown", showHelp);
    return () => document.removeEventListener("keydown", showHelp);
  }, [drawer]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeDrawer = () => { if (desktop.matches) setDrawer(false); };
    desktop.addEventListener("change", closeDrawer);
    return () => desktop.removeEventListener("change", closeDrawer);
  }, []);
  const [editing, setEditing] = useState(false);
  const profileFocus = useRef<HTMLElement | null>(null);
  const english = useDashboardEnglish();
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const { feed, unreadCount: unread, marking, error, mark, refresh, unreadOnly, setUnreadOnly, referenceTime } = useNotifications();
  const notifications = english ? "Notifications" : "Notifikasi";
  const markAll = english ? "Mark all as read" : "Tandai semua dibaca";
  const profile = english ? "Profile" : "Profil";
  const language = english ? "Language" : "Bahasa";
  const signOut = english ? "Sign out" : "Keluar";
  const shortcutsLabel = english ? "Keyboard shortcuts" : "Pintasan keyboard";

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

  const section = adminNavigation(access).flatMap(({ links }) => links)
    .find(({ href }) => isAdminLocation(path, href));
  const editorTitle = path === "/admin/posts/new" ? "Tulis artikel" : path.startsWith("/admin/posts/") ? "Editor artikel" : undefined;
  const heading = editorTitle ? translations[editorTitle][Number(english)]
    : section ? (english ? section.en : section.text) : profile;
  const compactLabel = sidebarCompact ? (english ? "Expand sidebar" : "Lebarkan sidebar") : (english ? "Collapse sidebar" : "Ciutkan sidebar");
  const account = (iconOnly: boolean, onNavigate?: () => void) => {
    const logoutButton = <Action variant="ghost" className="dashboard-nav-link w-full min-w-0 shrink" loading={loggingOut} aria-label={iconOnly ? signOut : undefined} title={iconOnly ? signOut : undefined}
      disabled={loggingOut} onClick={() => void logout()}>
      <Icon name="logout" /><span className={iconOnly ? "sr-only" : undefined}>{signOut}</span>
    </Action>;
    const shortcutButton = <Tooltip label={`${shortcutsLabel} (${dashboardShortcutKeys.help})`}>
      <Button variant="ghost" className="dashboard-nav-link dashboard-shortcuts-button" aria-label={shortcutsLabel}
        aria-haspopup="dialog" aria-keyshortcuts={dashboardShortcutKeys.help}
        data-testid={onNavigate ? "admin-drawer-shortcuts-button" : "admin-sidebar-shortcuts-button"}
        onClick={event => {
          shortcutFocus.current = onNavigate ? drawerButton.current : event.currentTarget;
          onNavigate?.();
          setShortcutsOpen(true);
        }}>
        <Keyboard aria-hidden="true" size={18} />
      </Button>
    </Tooltip>;
    return <div className="dashboard-sidebar-account">
      <Link href="/admin/profile" onClick={onNavigate} className="dashboard-nav-link" aria-current={path === "/admin/profile" ? "page" : undefined} title={iconOnly ? profile : undefined}>
        <Avatar name={user.name} url={user.avatarUrl} className="size-7 shrink-0 text-xs" />
        <span className={iconOnly ? "sr-only" : "truncate"}>{user.name}</span>
      </Link>
      <div className="dashboard-sidebar-account-actions">
        {iconOnly ? <>{shortcutButton}{logoutButton}</> : <>{logoutButton}{shortcutButton}</>}
      </div>
      {logoutError && <p role="alert" className="break-words px-2 text-xs">{logoutError}</p>}
    </div>;
  };

  return <div lang={english ? "en" : "id"} className="dashboard-workspace" data-compact={sidebarCompact || undefined}
    data-resizing={resizing || undefined} onTransitionEnd={event => {
      if (event.propertyName === "grid-template-columns") setResizing(false);
    }}>
    <a href="#admin-main-content" className="dashboard-skip-link">{english ? "Skip to content" : "Langsung ke konten"}</a>
    <aside data-tour="dashboard-sidebar" aria-label={english ? "Sidebar" : "Bilah samping"} className="dashboard-sidebar dashboard-sidebar-desktop">
      <div className="dashboard-sidebar-heading">
        {!sidebarCompact && <Link href="/admin" className="dashboard-brand">Blog Dashboard</Link>}
        <Button variant="ghost" className="dashboard-nav-link dashboard-sidebar-toggle" title={compactLabel} aria-label={compactLabel}
          aria-expanded={!sidebarCompact} data-testid="admin-sidebar-collapse-button" onClick={() => {
            setResizing(true);
            try {
              localStorage.setItem(sidebarKey, sidebarCompact ? "expanded" : "compact");
              window.dispatchEvent(new Event(sidebarEvent));
            } catch { setCompactFallback(!sidebarCompact); }
          }}>
          {sidebarCompact ? <PanelLeftOpen aria-hidden size={18} /> : <PanelLeftClose aria-hidden size={18} />}
        </Button>
      </div>
      <div className="dashboard-sidebar-scroll"><AdminNavigation unread={unread} access={access} english={english} compact={sidebarCompact} /></div>
      {account(sidebarCompact)}
    </aside>
    <div className="min-w-0">
      <div ref={scrollOrigin} className="dashboard-scroll-origin" aria-hidden="true" />
      <header className="dashboard-topbar" data-scrolled={scrolled || undefined}>
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Trigger asChild>
            <Button data-tour="dashboard-sidebar" ref={drawerButton} variant="ghost" aria-label={english ? "Open navigation" : "Buka navigasi"}
              title={english ? "Open navigation" : "Buka navigasi"} data-testid="admin-sidebar-open-button" className={control + " lg:hidden"}><Icon name="menu" /></Button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="dashboard-overlay lg:hidden" />
            <Dialog.Content className="dashboard-sidebar dashboard-mobile-sidebar lg:hidden"
              onCloseAutoFocus={event => {
                if (document.querySelector('.dashboard-shortcuts-panel[data-state="open"]')) event.preventDefault();
              }}>
              <div className="dashboard-sidebar-heading">
                <Dialog.Title className="dashboard-brand">Blog Dashboard</Dialog.Title>
                <Dialog.Close asChild><Button variant="ghost" aria-label={english ? "Close navigation" : "Tutup navigasi"}
                  title={english ? "Close navigation" : "Tutup navigasi"} className="dashboard-nav-link dashboard-sidebar-toggle"><X aria-hidden size={18} /></Button></Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">{english ? "Administration" : "Administrasi"}</Dialog.Description>
              <div className="dashboard-sidebar-scroll">
                <AdminNavigation unread={unread} access={access} english={english} onNavigate={() => setDrawer(false)} />
              </div>
              {account(false, () => setDrawer(false))}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <nav aria-label={english ? "Breadcrumb" : "Jejak navigasi"} className="dashboard-breadcrumb">
          {path !== "/admin" && <Link href="/admin">Dashboard</Link>}
          {editorTitle && section && <><span aria-hidden>/</span><Link href={section.href}>{english ? section.en : section.text}</Link></>}
          {path !== "/admin" && <span aria-hidden>/</span>}
          <span aria-current="page" className="truncate">{heading}</span>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          <CommandPalette access={access} english={english} drawerOpen={drawer} />
        <DataPopup testId="admin-language-button" label={language} tooltip={english ? "Change language" : "Ganti bahasa"} triggerContent={<Icon name="globe" />} triggerClass={control}>{(close) => <>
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
        <ThemeToggle testId="admin-theme-button" locale={english ? "en" : "id"} className={`inline-flex shrink-0 items-center focus-visible:outline-focus ${control}`} />
        <PageTourTrigger className={control} />
        <DataPopup notificationPanel testId="admin-notifications-button" label={unread ? `${notifications} (${unread})` : notifications} triggerClass={control} triggerContent={<>
          <Icon name="bell" />
          <span aria-hidden data-empty={unread === 0}
            className="notification-count absolute right-0.5 top-0.5 min-w-4 rounded-full bg-accent px-1 text-[10px] font-bold leading-4 tabular-nums text-[var(--color-on-accent)]">
            <span key={unread}>{unread > 99 ? "99+" : unread}</span>
          </span>
        </>}>{(close) => <>
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <h2 className="text-base font-bold">{notifications}</h2>
            <button type="button" className={notificationIconButton} aria-label={markAll} title={markAll}
              disabled={!unread || marking} onClick={() => void mark()}><CheckCheck size={18} aria-hidden="true" /></button>
          </div>
          <div role="group" aria-label={english ? "Show notifications" : "Tampilkan notifikasi"}
            className="flex gap-1 border-b border-rule px-3 py-1.5">
            {[false, true].map(value => <Button key={String(value)} variant="ghost" aria-pressed={value === unreadOnly}
              disabled={marking} data-testid={value ? "notification-popover-unread-toggle" : "notification-popover-all-toggle"}
              className="min-h-8 px-2 py-1 text-xs text-muted aria-pressed:bg-ui-surface-2 aria-pressed:text-ink"
              onClick={() => setUnreadOnly(value)}>
              {value ? (english ? "Unread" : "Belum dibaca") : (english ? "All" : "Semua")}
            </Button>)}
          </div>
          {(!feed || !feed.items.length) && <div className="px-4 py-2">
            <LoadState skeleton={<NotificationRowsSkeleton rows={3} />} loading={!error && !feed} error={error || undefined} retry={refresh}
              empty={feed?.items.length === 0 ? (unreadOnly ? (english ? "No unread notifications." : "Tidak ada notifikasi belum dibaca.") : (english ? "No notifications." : "Tidak ada notifikasi.")) : undefined} />
          </div>}
          {!!feed?.items.length && <ul className="max-h-[min(18rem,45dvh)] overflow-y-auto overscroll-contain divide-y divide-rule">
            {feed.items.slice(0, 5).map(item => <NotificationItem key={item.id} item={item} english={english} referenceTime={referenceTime} compact marking={marking}
              onMark={item => {
                if (unreadOnly) document.querySelector<HTMLElement>('[data-testid="notification-popover-unread-toggle"]')?.focus();
                void mark([item]);
              }} onOpen={async item => {
                if (item.unread && !await mark([item])) return;
                close();
                router.push(item.href);
              }} />)}
          </ul>}
          <div className="border-t border-rule px-3 py-2.5">
            <Link href={unreadOnly ? "/admin/notifications?unread=true" : "/dashboard/notifikasi"} prefetch={false} onClick={close}
              className="block rounded-lg px-3 py-2 text-center font-semibold text-accent hover:bg-ui-surface-2 focus-visible:outline-focus">
              {english ? "View all" : "Lihat semua"}
            </Link>
          </div>
        </>}</DataPopup>
        <DataPopup testId="admin-profile-button" label={profile} triggerClass={control} triggerContent={<Avatar name={user.name} url={user.avatarUrl} className="size-9 text-xs" />}>{(close) => <>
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
      <div ref={content} id="admin-main-content" tabIndex={-1} className="dashboard-content">
        {children}
      </div>
    </div>
    <KeyboardShortcuts english={english} editor={!!editorTitle} open={shortcutsOpen} onOpenChange={setShortcutsOpen}
      restoreFocus={() => {
        const previous = shortcutFocus.current;
        const target = previous?.isConnected && previous !== document.body && previous.getClientRects().length
          ? previous : content.current;
        target?.focus({ preventScroll: true });
      }} />
    <ToastRegion />
    {editing && <EditProfileModal user={user} close={() => {
      setEditing(false);
      requestAnimationFrame(() => profileFocus.current?.focus());
    }} />}
  </div>;
}

const translations: Record<string, readonly [string, string]> = {
  Unduh: ["Unduhan", "Downloads"], Stats: ["Statistik", "Statistics"],
  Iklan: ["Iklan", "Ads"], Artikel: ["Artikel", "Articles"], "Trash artikel": ["Sampah artikel", "Trashed articles"],
  "Pustaka Media": ["Pustaka Media", "Media library"], "Pustaka media": ["Pustaka media", "Media library"],
  "Profil saya": ["Profil saya", "My profile"], Notifikasi: ["Notifikasi", "Notifications"],
  Taksonomi: ["Taksonomi", "Taxonomy"], Pengaturan: ["Pengaturan", "Settings"],
  "Moderasi komentar": ["Moderasi komentar", "Comment moderation"], "Pengaturan situs": ["Pengaturan situs", "Site settings"],
  Pengguna: ["Pengguna", "Users"], "Editor artikel": ["Editor artikel", "Article editor"], "Tulis artikel": ["Tulis artikel", "Write an article"],
};

export function DashboardPageHeading({ title, actions }: { title: string; actions?: ReactNode }) {
  const english = useDashboardEnglish();
  const heading = translations[title]?.[Number(english)] ?? title;
  const info = descriptions[title]?.[Number(english)];
  return <div data-tour="page-heading" className="dashboard-page-heading">
    <div className="flex min-w-0 items-center gap-2">
      <h1 className="font-display font-bold tracking-tight">{heading}</h1>
      {info && <DataPopup label={title === "Notifikasi" ? (english ? "About the Notifications page" : "Informasi halaman Notifikasi") : (english ? "About this page" : "Informasi halaman")} tooltip={info}
        testId={title === "Notifikasi" ? "notifications-info-button" : undefined}
        triggerClass={control + " shrink-0 text-accent"} triggerContent={<Icon name="info" />}>{() => <p>{info}</p>}</DataPopup>}
    </div>
    {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
  </div>;
}
