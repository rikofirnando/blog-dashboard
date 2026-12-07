import { creatorSocials } from "@/lib/admin-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { getSiteProfile } from "@/server/services/admin-workspace";
import { field } from "../client";
import { adminActor, Workspace } from "../workspace";
import { saveSettings } from "./actions";

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const actor = await adminActor("settings:manage");
  const state = await searchParams;
  const info = await getSiteProfile();
  return <Workspace actor={actor} title="Pengaturan">
    <Card className="max-w-3xl"><form action={saveSettings} className="space-y-4">
      <h2 className="font-display text-xl font-bold">Identitas blog</h2>
      <label className="block">Judul situs<input className={field} name="title" defaultValue={info.title} required maxLength={100} /></label>
      <label className="block">Deskripsi<textarea className={field} name="description" defaultValue={info.description} maxLength={320} /></label>
      <label className="block">Portofolio<input className={field} name="portfolio" type="url" defaultValue={info.portfolio} /></label>
      <label className="block">Tentang blog ini<textarea className={field} name="about" defaultValue={info.about} maxLength={3000} rows={5} /></label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Tautan profil pembuat</legend>
        {Object.entries(creatorSocials).map(([key, label]) => <label className="block" key={key}>
          {label}<input className={field} name={key} type={key === "email" ? "email" : "url"}
            maxLength={key === "email" ? 254 : 2048} defaultValue={info[key as keyof typeof creatorSocials]} />
        </label>)}
      </fieldset>
      {state.saved && <p role="status">Pengaturan disimpan.</p>}
      {state.error && <p role="alert">Periksa isian judul dan tautan.</p>}
      <Button type="submit">Simpan pengaturan</Button>
    </form></Card>
    <Card className="max-w-3xl"><h2 className="font-display text-xl font-bold">Layanan</h2>
      <p className="mt-2 text-sm text-muted">SMTP {process.env.SMTP_URL && process.env.SMTP_FROM ? "dikonfigurasi" : "belum dikonfigurasi"}. Embed didukung untuk YouTube dan Vimeo.</p>
    </Card>
  </Workspace>;
}
