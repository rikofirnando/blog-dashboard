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
  ["settings:manage", "Mengelola pengaturan situs"],
  ["user:manage", "Mengelola pengguna dan izin"],
] as const;

export type Permission = typeof permissionCatalog[number][0];

export const permissionCodes = permissionCatalog.map(([code]) => code);

export const rolePresets = {
  Editor: ["post:read", "post:create", "post:update:any", "post:publish", "media:upload", "comment:moderate"],
  Kontributor: ["post:create", "post:update:own", "media:upload"],
  Reviewer: ["post:read"],
} satisfies Record<string, Permission[]>;
