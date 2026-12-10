export const permissionCatalog = [
  ["post:read", "Melihat semua artikel dan draf"],
  ["post:create", "Membuat draf"],
  ["post:update:own", "Mengedit artikel sendiri"],
  ["post:update:any", "Mengedit semua artikel dan mengganti penulis"],
  ["post:publish", "Menerbitkan, menjadwalkan, menarik, dan mengarsipkan artikel"],
  ["post:delete", "Memindahkan ke Trash, memulihkan, dan menghapus permanen"],
  ["media:upload", "Mengunggah media"],
  ["media:delete", "Menghapus media"],
  ["notion:import", "Mengimpor konten Notion dan Markdown"],
  ["taxonomy:manage", "Mengelola kategori, tag, dan seri"],
  ["comment:moderate", "Memoderasi komentar"],
  ["scheduler:manage", "Mengelola aturan dan antrean scheduler"],
  ["ads:manage", "Mengelola banner dan pengajuan iklan"],
  ["feedback:manage", "Mengelola masukan dan membalas pengirim"],
  ["settings:manage", "Mengelola pengaturan situs"],
  ["user:manage", "Mengelola pengguna dan izin"],
] as const;

export type Permission = typeof permissionCatalog[number][0];

export const permissionCodes = permissionCatalog.map(([code]) => code);

export const rolePresets = {
  "Super Admin": permissionCodes,
  Admin: permissionCodes.filter((code) => code !== "user:manage"),
  Editor: ["post:read", "post:create", "post:update:any", "post:publish", "media:upload", "comment:moderate"],
  Author: ["post:create", "post:update:own", "post:publish", "media:upload"],
  Kontributor: ["post:create", "post:update:own", "media:upload"],
  Reviewer: ["post:read"],
  "Custom Role": [],
} satisfies Record<string, Permission[]>;

export const permissionGroups = {
  "Artikel & Konten": ["post:read", "post:create", "post:update:own", "post:update:any", "post:publish", "post:delete", "notion:import"],
  "Media & Taksonomi": ["media:upload", "media:delete", "taxonomy:manage"],
  "Komentar & Feedback": ["comment:moderate", "feedback:manage"],
  "Scheduler & Iklan": ["scheduler:manage", "ads:manage"],
  "Sistem, Audit, & Pengguna": ["settings:manage", "user:manage"],
} satisfies Record<string, Permission[]>;
