"use client";

import { SingleSelect } from "@/components/ui/single-select";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { profilePhotoMaxBytes } from "@/lib/auth-input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { AtSign, Camera, FileText, Globe, Link2, LoaderCircle, Lock, Phone, Plus, Save, User, X } from "lucide-react";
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
  ["name", "Nama lengkap", User, "text", 120],
  ["phone", "Nomor telepon", Phone, "tel", 30],
  ["bio", "Bio", FileText, "text", 500],
  ["linkedin", "LinkedIn", Link2, "url", 2048],
  ["instagram", "Instagram", Camera, "url", 2048],
  ["twitter", "Twitter / X", AtSign, "url", 2048],
  ["website", "Website", Globe, "url", 2048],
] as const;

const labelClass = "mb-1.5 block text-sm font-medium";
const optionalClass = "ml-1 text-[11px] font-normal normal-case tracking-normal text-muted";
const controlClass = field + " box-border block border-[var(--ui-border-input)] text-sm";
const inputClass = controlClass + " h-10 py-0";
const formClass = "flex min-h-0 flex-1 flex-col";
const bodyClass = "min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-6";
const footerClass = "flex shrink-0 flex-wrap items-center gap-2 border-t border-rule px-4 py-3 sm:px-6";
const footerButton = "h-10 gap-2 rounded-lg px-2.5 py-0 text-sm sm:px-4";
const iconClass = "size-4 shrink-0";

function encodePhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Foto belum dapat dibaca."));
    reader.readAsDataURL(file);
  });
}

export function EditProfileModal({ user, close, saved, returnFocus }: {
  user: EditableProfile; close: () => void; saved?: () => void; returnFocus?: () => void;
}) {
  const router = useRouter();
  const photoId = useId();
  const skillsId = useId();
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

  const feedback = error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>;

  return <Modal open framed title={password ? "Ganti Password" : "Edit profil"} returnFocus={returnFocus} testId="profil-edit-dialog"
    description={password ? "Perubahan kata sandi akan mengakhiri seluruh sesi aktif." : "Perbarui data kamu, foto profil, dan keahlian."}
    dismissible={!busy} onOpenChange={(open) => { if (!open) close(); }}>
    <form className={password ? "hidden" : formClass} onSubmit={submit} aria-busy={busy}>
      <div className={bodyClass} data-testid="profil-edit-body">
        {!password && feedback}
        <div className="flex items-center gap-4 border-b border-rule pb-3">
          <Avatar name={user.name} url={photo?.url ?? user.avatarUrl} className="size-14 text-lg" />
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <div>
              <p className="text-sm font-semibold">Foto Profil</p>
              <p className="text-xs text-muted">Maksimal 2 MB</p>
            </div>
            <div>
              <input className="peer sr-only" id={photoId} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={busy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (!file) return;
                  if (file.size > profilePhotoMaxBytes) { setError("Ukuran foto maksimal 2 MB."); return; }
                  setError("");
                  setPhoto({ file, url: URL.createObjectURL(file) });
                }} />
              <label htmlFor={photoId} className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-rule bg-card px-3 text-sm font-semibold text-ink hover:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
                <Camera className={iconClass} aria-hidden="true" />Ganti Foto Profil
              </label>
            </div>
          </div>
        </div>

        <div className="grid min-w-0 gap-x-4 gap-y-4 sm:grid-cols-2">
          {fields.map(([name, label, FieldIcon, type, maxLength]) => <label key={name} className={name === "bio" ? "col-span-full min-w-0" : "min-w-0"}>
            <span className={labelClass}>{label}{name !== "name" && <span className={optionalClass}> Opsional</span>}</span>
            <span className="relative block">
              <FieldIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted" />
              {name === "bio" ? <textarea name={name} className={controlClass + " min-h-[60px] max-h-[160px] resize-y py-2 pl-9"}
                defaultValue={user[name] ?? ""} rows={2} maxLength={maxLength} /> :
                <input name={name} type={type} className={inputClass + " pl-9"} defaultValue={user[name] ?? ""}
                  maxLength={maxLength} required={name === "name"} />}
            </span>
          </label>)}

          <div className="min-w-0 self-end">
            <label htmlFor={skillsId} className={labelClass}>Keahlian</label>
            <SingleSelect id={skillsId} variant="surface" size="md" className="grid min-w-0"
              triggerClassName="!h-10 !min-h-10" data-testid="profil-skills-select" value="" disabled={skills.length >= 20}
              placeholder="Pilih skill dari katalog..." onValueChange={addSkill} searchable>
              <option value="" disabled>Pilih skill dari katalog...</option>
              {catalog.filter((skill) => !skills.some((value) => value.toLowerCase() === skill.toLowerCase())).map((skill) => <option key={skill} value={skill}>{skill}</option>)}
            </SingleSelect>
          </div>
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <label className="min-w-28 flex-1">
              <span className={labelClass}>Skill Lainnya<span className={optionalClass}> Opsional</span></span>
              <input className={inputClass} value={custom} maxLength={40} placeholder="Tambah skill custom..."
                onChange={(event) => setCustom(event.target.value)} onKeyDown={(event) => {
                  if (event.key === "Enter") { event.preventDefault(); addSkill(custom); }
                }} />
            </label>
            <Button type="button" variant="outline" className={footerButton + " border-[var(--ui-border-input)]"}
              data-testid="profil-skill-custom-button" aria-label="Tambah skill custom" title="Tambah skill custom"
              disabled={!custom.trim() || skills.length >= 20} onClick={() => addSkill(custom)}>
              <Plus className={iconClass} aria-hidden="true" />Tambah
            </Button>
          </div>
          {skills.length > 0 && <ul className="col-span-full flex min-w-0 flex-wrap gap-1.5 pt-1" data-testid="profil-skills-list">
            {skills.map((skill) => <li key={skill} className="min-w-0 max-w-full">
              <Button type="button" variant="outline" className="h-10 max-w-full gap-2 rounded-lg bg-paper px-2.5 py-0 text-sm text-accent"
                aria-label={`Hapus skill ${skill}`} onClick={() => setSkills(skills.filter((value) => value !== skill))}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{skill}</span>
                <X className={iconClass} aria-hidden="true" />
              </Button>
            </li>)}
          </ul>}
        </div>
      </div>

      <div className={footerClass + " justify-between"}>
        <Button type="button" variant="ghost" className={footerButton + " text-accent"} disabled={busy}
          onClick={() => { setPassword(true); setError(""); }}>
          <Lock className={iconClass} aria-hidden="true" />Ganti Password
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className={footerButton} onClick={close} disabled={busy}>
            <X className={iconClass} aria-hidden="true" />Batal
          </Button>
          <Button type="submit" className={footerButton} disabled={busy}>
            {busy ? <LoaderCircle className={iconClass + " motion-safe:animate-spin"} aria-hidden="true" /> :
              <Save className={iconClass} aria-hidden="true" />}Simpan
          </Button>
        </div>
      </div>
    </form>
    {password && <form className={formClass} onSubmit={submit} aria-busy={busy}>
      <div className={bodyClass}>
        {feedback}
        <label className="block"><span className={labelClass}>Kata sandi saat ini</span>
          <input className={inputClass} type="password" name="currentPassword" autoComplete="current-password" required autoFocus />
        </label>
        <label className="block"><span className={labelClass}>Kata sandi baru</span>
          <input className={inputClass} type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required />
        </label>
      </div>
      <div className={footerClass + " justify-end"}>
        <Button type="button" variant="outline" className={footerButton} disabled={busy} onClick={() => { setPassword(false); setError(""); }}><X className={iconClass} aria-hidden="true" />Kembali ke profil</Button>
        <Button type="submit" className={footerButton} disabled={busy}><Save className={iconClass} aria-hidden="true" />Ganti kata sandi</Button>
      </div>
    </form>}
  </Modal>;
}
