"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { profilePhotoMaxBytes } from "@/lib/auth-input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Icon, type IconName } from "@/components/ui/icon";
import { Avatar } from "../avatar";
import { ApiError, field, formText, request } from "../client";

export type EditableProfile = {
  name: string; avatarUrl: string | null; bio: string | null; phone: string | null; linkedin: string | null;
  instagram: string | null; twitter: string | null; website: string | null; skills: string[];
};

const catalog = [
  "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Python", "PostgreSQL", "Docker",
  "Git", "Playwright", "QA Automation", "Linux", "Networking", "CI/CD", "UI/UX",
];
const fields = [
  ["name", "Nama lengkap", "person", "text", 120],
  ["phone", "Nomor telepon", "phone", "tel", 30],
  ["bio", "Bio", "articles", "text", 500],
  ["linkedin", "LinkedIn", "link", "url", 2048],
  ["instagram", "Instagram", "image", "url", 2048],
  ["twitter", "Twitter / X", "link", "url", 2048],
  ["website", "Website", "globe", "url", 2048],
] as const satisfies readonly (readonly [keyof EditableProfile, string, IconName, string, number])[];

function encodePhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Foto belum dapat dibaca."));
    reader.readAsDataURL(file);
  });
}

export function EditProfileModal({ user, close, saved }: {
  user: EditableProfile; close: () => void; saved?: () => void;
}) {
  const router = useRouter();
  const photoId = useId();
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  const [skills, setSkills] = useState(user.skills);
  const [custom, setCustom] = useState("");
  const [password, setPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  function addSkill(value: string) {
    const skill = value.trim();
    if (skill && !skills.some((existing) => existing.toLowerCase() === skill.toLowerCase()) && skills.length < 20) {
      setSkills([...skills, skill]);
      setCustom("");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      if (password) {
        await request("/api/auth/profile", "PATCH", {
          action: "password", currentPassword: formText(form, "currentPassword"), password: formText(form, "password"),
        });
        window.location.replace("/admin/login");
        return;
      }
      await request("/api/auth/profile", "PATCH", {
        action: "update", ...Object.fromEntries(fields.map(([name]) => [name, formText(form, name)])),
        skills, photo: photo && await encodePhoto(photo.file),
      });
      saved?.();
      close();
      router.refresh();
    } catch (cause) {
      const messages: Record<string, string> = {
        INVALID_INPUT: "Periksa nama, nomor telepon, dan tautan HTTPS.",
        INVALID_PROFILE_PHOTO: "Pilih file gambar yang valid dengan ukuran maksimal 2 MB.",
      };
      setError(cause instanceof ApiError ? messages[cause.code] ?? cause.message : (cause as Error).message);
    } finally { setBusy(false); }
  }

  return <Modal open title={password ? "Ganti Password" : "Edit Profil"}
    description={password ? "Perubahan kata sandi akan mengakhiri seluruh sesi aktif." : "Perbarui data kamu, foto profil, dan keahlian."}
    dismissible={!busy} onOpenChange={(open) => { if (!open) close(); }}>
    {error && <p role="alert" className="mb-3 text-sm text-[var(--color-danger)]">{error}</p>}
    <div hidden={password}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="flex flex-col items-center gap-2">
          <Avatar name={user.name} url={photo?.url ?? user.avatarUrl} className="size-24 text-2xl" />
          <input className="peer sr-only" id={photoId} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (!file) return;
              if (file.size > profilePhotoMaxBytes) { setError("Ukuran foto maksimal 2 MB."); return; }
              setError("");
              setPhoto({ file, url: URL.createObjectURL(file) });
            }} />
          <label htmlFor={photoId} className="cursor-pointer rounded-full px-3 py-2 text-sm font-semibold text-accent hover:bg-paper peer-focus-visible:outline peer-focus-visible:outline-focus">
            Ganti Foto Profil
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(([name, label, icon, type, maxLength]) => <label key={name} className={name === "bio" ? "sm:col-span-2" : ""}>
            <span className="text-xs font-bold uppercase">{label}</span>
            {name !== "name" && <span className="ml-2 text-xs text-muted"> Opsional</span>}
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-3 text-muted"><Icon name={icon} /></span>
              {name === "bio" ? <textarea name={name} className={field + " rounded-xl pl-10"} defaultValue={user[name] ?? ""} rows={2} maxLength={maxLength} /> :
                <input name={name} type={type} className={field + " rounded-full pl-10"} defaultValue={user[name] ?? ""} maxLength={maxLength} required={name === "name"} />}
            </span>
          </label>)}
        </div>
        <label className="block text-xs font-bold">SKILLS
          <SingleSelect className="mt-1 block min-w-0" value="" disabled={skills.length >= 20} onValueChange={addSkill} searchable>
            <option value="">Pilih skill dari katalog...</option>
            {catalog.filter((skill) => !skills.some((value) => value.toLowerCase() === skill.toLowerCase())).map((skill) => <option key={skill} value={skill}>{skill}</option>)}
          </SingleSelect>
        </label>
        {skills.length > 0 && <ul className="flex flex-wrap gap-2">
          {skills.map((skill) => <li key={skill}><button type="button" className="rounded-full border border-rule bg-paper px-3 py-1.5 text-sm text-accent"
            aria-label={`Hapus skill ${skill}`} onClick={() => setSkills(skills.filter((value) => value !== skill))}>{skill} ×</button></li>)}
        </ul>}
        <div className="flex items-end gap-2">
          <label className="flex-1 text-xs font-bold">SKILL LAINNYA <span className="font-normal text-muted">Opsional</span>
            <input className={field + " rounded-full text-sm font-normal"} value={custom} maxLength={40} placeholder="Tambah skill custom..."
              onChange={(event) => setCustom(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter") { event.preventDefault(); addSkill(custom); }
              }} />
          </label>
          <Button type="button" variant="outline" className="rounded-full" aria-label="Tambah skill" disabled={!custom.trim() || skills.length >= 20}
            onClick={() => addSkill(custom)}><Icon name="plus" /></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-4">
          <Button type="button" variant="ghost" className="text-accent" disabled={busy}
            onClick={() => { setPassword(true); setError(""); }}><Icon name="lock" />Ganti Password</Button>
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" className="rounded-full" onClick={close} disabled={busy}>Batal</Button>
            <Button type="submit" className="rounded-full" disabled={busy}>Simpan</Button>
          </div>
        </div>
      </form>
    </div>
    {password && <form className="space-y-3" onSubmit={submit}>
      <label className="block">Kata sandi saat ini<input className={field + " rounded-full"} type="password" name="currentPassword" autoComplete="current-password" required autoFocus /></label>
      <label className="block">Kata sandi baru<input className={field + " rounded-full"} type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={() => { setPassword(false); setError(""); }}>Kembali ke profil</Button>
        <Button type="submit" className="rounded-full" disabled={busy}>Ganti dan keluarkan semua sesi</Button>
      </div>
    </form>}
  </Modal>;
}
