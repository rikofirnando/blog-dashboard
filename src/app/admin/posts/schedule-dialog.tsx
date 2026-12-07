"use client";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { publicationBatchInput } from "@/lib/scheduler-input";
import { ApiError, field, request } from "../client";
import type { PostListRow } from "./posts-table";

export function ScheduleDialog({ posts, close, onSaved }: {
  posts: PostListRow[]; close: () => void; onSaved: (count: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dates, setDates] = useState<Record<string, string>>({});
  return <Modal open onOpenChange={(open) => { if (!open) close(); }} dismissible={!busy}
    title="Jadwalkan Publikasi Artikel" description="Pilih tanggal dan jam tayang WIB untuk setiap artikel.">
    <form className="space-y-3" onSubmit={async (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const parsed = publicationBatchInput.safeParse({ entries: posts.map(({ id, version }) => ({
        id, version, date: dates[id], time: form.get(id + "-time"),
      })) });
      if (!parsed.success || parsed.data.entries.some(({ date, time }) => +new Date(`${date}T${time}:00+07:00`) <= Date.now())) {
        setError("Isi tanggal dan jam tayang di masa depan untuk setiap artikel.");
        return;
      }
      setBusy(true);
      setError("");
      try {
        const { scheduled } = await request<{ scheduled: number }>("/api/admin/posts/schedule", "POST", parsed.data);
        onSaved(scheduled);
      } catch (cause) {
        setError(cause instanceof ApiError ? cause.message : "Jadwal belum dapat disimpan.");
      } finally { setBusy(false); }
    }}>
      {posts.some(({ status }) => status === "published") && <p className="text-sm text-muted">Artikel yang sudah terbit akan ditarik dari blog publik hingga jadwal barunya tiba.</p>}
      {posts.length > 1 && <Button variant="outline" disabled={busy || !dates[posts[0].id]}
        onClick={() => setDates(Object.fromEntries(posts.map(({ id }) => [id, dates[posts[0].id]])))}>
        Terapkan tanggal sama
      </Button>}
      {posts.map(({ id, title }) => <fieldset key={id} className="grid gap-2 rounded-md border border-rule bg-paper p-3 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">{title}</legend>
        <label className="text-sm">Tanggal<input className={field} type="date" required disabled={busy}
          value={dates[id] ?? ""} onChange={(event) => setDates((current) => ({ ...current, [id]: event.target.value }))} /></label>
        <label className="text-sm">Jam (WIB)<input className={field} type="time" name={id + "-time"} required disabled={busy} /></label>
      </fieldset>)}
      {error && <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={close} disabled={busy}>Batal</Button>
        <Button type="submit" disabled={busy}>Simpan Jadwal</Button>
      </div>
    </form>
  </Modal>;
}
