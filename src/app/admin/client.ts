export const field = "w-full rounded-lg border border-rule bg-[var(--color-field)] px-3 py-2 focus-visible:outline-focus";
export const button = "rounded-lg border border-accent px-4 py-2 font-semibold text-accent focus-visible:outline-focus disabled:opacity-50";
export const card = "space-y-4 rounded-card border border-rule bg-card p-5";

const messages: Record<string, string> = {
  INVALID_CREDENTIALS: "Email atau kata sandi salah.",
  INVALID_TOTP: "Kode salah, sudah dipakai, atau tantangan telah kedaluwarsa.",
  INVALID_TOKEN: "Tautan tidak valid, sudah digunakan, atau telah kedaluwarsa.",
  TAXONOMY_DUPLICATE: "Nama atau slug sudah digunakan. Duplikat tidak diperbolehkan. Gunakan nama dan slug yang berbeda.",
  INVALID_INPUT: "Periksa kembali data yang diisi.",
  UNAUTHORIZED: "Sesi berakhir. Silakan masuk kembali.",
  FORBIDDEN: "Anda tidak memiliki izin untuk tindakan ini.",
  EMAIL_EXISTS: "Email sudah terdaftar.",
  LAST_SUPER_ADMIN: "Super Admin aktif terakhir tidak dapat dinonaktifkan atau diturunkan.",
  SUPER_ADMIN_SELF: "Super Admin tidak dapat menonaktifkan atau menurunkan akunnya sendiri.",
  USE_PROFILE: "Gunakan halaman Profil saya untuk mengubah keamanan akun sendiri.",
  USER_INACTIVE: "Aktifkan akun sebelum mengirim tautan.",
  ALT_REQUIRED: "Isi alt text gambar dan sampul, atau tandai gambar sebagai dekoratif.",
  TOO_MANY_JUMP_BREAKS: "Gunakan maksimal satu jump break.",
  VERSION_CONFLICT: "Artikel sudah disimpan oleh sesi lain.",
  PERMALINK_EXISTS: "Permalink sudah digunakan.",
  INVALID_DOCUMENT: "Struktur artikel belum bisa disimpan.",
  MEDIA_NOT_READY: "Tunggu hingga media selesai diproses.",
  MEDIA_IN_USE: "Media masih dipakai oleh artikel.",
  TOTP_REQUIRED: "Super Admin wajib mengaktifkan 2FA.",
};

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(messages[code] ?? "Permintaan gagal. Coba lagi.");
  }
}

export async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const result = await fetch(path, {
    method,
    ...(body === undefined ? {} : {
      body: JSON.stringify(body), headers: { "Content-Type": "application/json" },
    }),
  });
  const data = result.status === 204 ? undefined : await result.json().catch(() => undefined);
  if (!result.ok) throw new ApiError(result.status, data?.error ?? "REQUEST_FAILED");
  return data;
}

export function formText(form: FormData, fieldName: string) {
  return String(form.get(fieldName) ?? "");
}

export function dateLabel(value: string | null) {
  return value ? new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
  }).format(new Date(value)) : "—";
}
