import { z } from "zod";

export const majors = [
  "Teknik Informatika",
  "Sistem Informasi",
  "Rekayasa Perangkat Lunak",
  "Teknologi Informasi",
  "Data Science",
  "Manajemen Informatika",
  "Keamanan Siber",
  "Teknik Elektro",
];
export const tracks = ["Reguler", "Beasiswa Prestasi", "Karyawan / Transfer"];
export const genders = ["Laki-laki", "Perempuan"];
export const clubs = [
  "Robotika",
  "Cyber Security",
  "Pemrograman",
  "Tenis Meja",
  "Fotografi",
  "Paduan Suara",
  "Bahasa Inggris",
];
export const labels = {
  "first-name": ["Nama Depan", "First name"],
  "last-name": ["Nama Belakang", "Last name"],
  email: ["Email Aktif", "Email"],
  phone: ["Nomor Telepon / WhatsApp", "Phone / WhatsApp"],
  "birth-date": ["Tanggal Lahir", "Birth date"],
  gender: ["Jenis Kelamin", "Gender"],
  "home-address": ["Alamat Rumah (Sesuai KTP)", "Home address"],
  "same-address": ["Alamat domisili saat ini sama dengan alamat rumah", "Current address matches home address"],
  "domicile-address": ["Alamat Domisili Saat Ini", "Current address"],
  school: ["Asal Sekolah (SMA/SMK/MA)", "School"],
  major: ["Jurusan / Program Studi", "Major"],
  track: ["Jalur Pendaftaran", "Admission track"],
  score: ["Nilai Rata-rata Rapor / Ujian", "Average grade"],
  club: ["Minat UKM / Ekstrakurikuler", "Clubs"],
  notes: ["Catatan Tambahan / Motivasi", "Notes / motivation"],
  "file-required": ["Berkas Wajib", "Required file"],
  "file-optional": ["Sertifikat / Portofolio", "Certificate / portfolio"],
  "agree-terms": [
    "Saya menyatakan data simulasi yang diisi adalah benar dan bukan data pribadi asli.",
    "I confirm these are accurate simulated details without real personal data.",
  ],
} as const;
export type Key = keyof typeof labels;
export const keys = Object.keys(labels) as Key[];
export type Upload = "file-required" | "file-optional";
export type Values = Record<Exclude<Key, Upload | "same-address" | "agree-terms" | "club">, string> &
  Record<Upload, File | null> & { "same-address": boolean; "agree-terms": boolean; club: string[] };
export const empty: Values = {
  "first-name": "",
  "last-name": "",
  email: "",
  phone: "",
  "birth-date": "",
  gender: "",
  "home-address": "",
  "same-address": false,
  "domicile-address": "",
  school: "",
  major: "",
  track: "",
  score: "",
  club: [],
  notes: "",
  "file-required": null,
  "file-optional": null,
  "agree-terms": false,
};
export const optional: Key[] = ["last-name", "same-address", "score", "club", "notes", "file-optional"];
export const isRequired = (key: Key, data: Values) =>
  !optional.includes(key) && !(key === "domicile-address" && data["same-address"]);
export function address(data: Values) {
  const readOnly = data["same-address"];
  return { readOnly, value: readOnly ? data["home-address"] : data["domicile-address"] };
}
export function example(): Values {
  return {
    ...empty,
    "first-name": "Budi",
    "last-name": "Pratama",
    email: "budi@example.com",
    phone: "081234567890",
    "birth-date": "2005-08-21",
    gender: genders[0],
    "home-address": "Jalan Contoh No. 10",
    "same-address": true,
    school: "SMA Negeri 1 Bandung",
    major: majors[0],
    track: tracks[0],
    score: "87.50",
    club: [clubs[0]],
    notes: "Ingin belajar robotika.",
    "agree-terms": true,
    "file-required": new File(
      [
        Uint8Array.from(
          atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="),
          (c) => c.charCodeAt(0),
        ),
      ],
      "contoh.png",
      { type: "image/png" },
    ),
  };
}
export function age(date: string, now: Date) {
  const [y, m, d] = date.split("-").map(Number);
  const birth = new Date(y, m - 1, d);
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    birth.getFullYear() !== y ||
    birth.getMonth() !== m - 1 ||
    birth.getDate() !== d
  )
    return NaN;
  return now.getFullYear() - y - Number(now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d));
}
export type T = (id: string, en: string) => string;
export function fileError(file: Pick<File, "name" | "size" | "type">, t: T) {
  if (!(
    (/\.pdf$/i.test(file.name) && file.type === "application/pdf") ||
    (/\.jpe?g$/i.test(file.name) && file.type === "image/jpeg") ||
    (/\.png$/i.test(file.name) && file.type === "image/png")
  ))
    return t("Pilih PDF, JPG, JPEG atau PNG dengan tipe yang sesuai.", "Choose a matching PDF, JPG, JPEG or PNG.");
  if (!file.size || file.size > 2 * 1024 ** 2)
    return t("File harus berisi data dan maksimal 2 MB.", "Choose a nonempty file up to 2 MB.");
}
const email = z.string().email();
export function validate(data: Values, bug: boolean, t: T, now = new Date()) {
  const errors: Partial<Record<Key, string>> = {};
  for (const key of keys) {
    const value = data[key];
    if (isRequired(key, data) && !(typeof value === "string" ? value.trim() : value))
      errors[key] = t("Wajib diisi.", "Required.");
  }
  const name = data["first-name"].trim();
  if (
    name &&
    ((name.match(/\p{L}/gu)?.length ?? 0) < 2 || name.length > 50 || !/^[\p{L}\p{M} .’'-]+$/u.test(name))
  )
    errors["first-name"] = t(
      "Minimal 2 huruf, maksimal 50 karakter tanpa angka.",
      "Use at least 2 letters, up to 50 characters without digits.",
    );
  if (data["last-name"].length > 50) errors["last-name"] = t("Maksimal 50 karakter.", "Up to 50 characters.");
  if (data.email && !bug && (!email.safeParse(data.email).success || data.email.includes("..")))
    errors.email = t(
      "Gunakan format nama@domain.com tanpa spasi atau titik ganda.",
      "Use name@domain.com without spaces or double dots.",
    );
  if (data.phone && !/^(?:08\d{8,12}|\+628\d{7,11})$/.test(data.phone))
    errors.phone = t(
      "Gunakan 10–14 digit dengan awalan 08 atau +628.",
      "Use 10–14 digits starting with 08 or +628.",
    );
  const years = age(data["birth-date"], now);
  if (data["birth-date"] && !(bug && years < 0) && !(years >= 15 && years <= 80))
    errors["birth-date"] = t(
      "Usia harus 15–80 tahun. Tanggal masa depan tidak valid.",
      "Age must be 15–80. Future dates are invalid.",
    );
  if (data["home-address"].trim().length < 10 || data["home-address"].length > 200)
    errors["home-address"] = t("Isi 10–200 karakter.", "Enter 10–200 characters.");
  if (!data["same-address"] && data["domicile-address"].trim().length < 10)
    errors["domicile-address"] = t("Isi minimal 10 karakter.", "Enter at least 10 characters.");
  if (!majors.includes(data.major)) errors.major = t("Pilih jurusan dari daftar.", "Select a listed major.");
  if (data.score && (!/^\d+([.,]\d{1,2})?$/.test(data.score) || Number(data.score.replace(",", ".")) > 100))
    errors.score = t("Gunakan nilai 0–100 dengan maksimal 2 desimal.", "Use 0–100 with up to 2 decimals.");
  if (data.club.length > 3) errors.club = t("Pilih maksimal 3 UKM.", "Select up to 3 clubs.");
  if (data.notes.length > 300) errors.notes = t("Maksimal 300 karakter.", "Up to 300 characters.");
  for (const key of ["file-required", "file-optional"] as const) {
    const problem = data[key] && fileError(data[key], t);
    if (problem) errors[key] = problem;
  }
  return errors;
}
export function size(bytes: number) {
  return bytes >= 1024 ** 2
    ? (bytes / 1024 ** 2).toFixed(2) + " MB"
    : Math.max(0.01, bytes / 1024).toFixed(2) + " KB";
}
export function receipt(data: Values, t: T) {
  const rows = keys.map((key) => {
    const value = key === "domicile-address" ? address(data).value : data[key];
    const text =
      typeof value === "boolean"
        ? value
          ? t("Ya", "Yes")
          : t("Tidak", "No")
        : Array.isArray(value)
          ? value.join(", ")
          : typeof value === "string"
            ? value.trim()
            : value && [value.name, size(value.size), value.type].join(" · ");
    return [t(labels[key][0], labels[key][1]), text || t("- (dikosongkan)", "- (blank)")];
  });
  return {
    number: "REG-2026-" + Math.floor(1000 + Math.random() * 9000),
    time: new Date().toLocaleString("id-ID"),
    rows,
  };
}
