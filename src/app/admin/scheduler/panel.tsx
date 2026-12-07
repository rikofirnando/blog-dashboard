"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { SocialIcon } from "@/components/ui/social-icon";
import { StatusBadge } from "../status-badge";
import { RowAction, TableHeading } from "../data-controls";
import { Table } from "@/components/ui/surface";
import { maxRuleSlots, socialPlatforms, type SocialPlatform, type SchedulerRule } from "@/lib/scheduler-input";
import type { schedulerWorkspace } from "@/server/services/scheduler";
import { useNotifications } from "../notifications/state";
import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";
import { ApiError, dateLabel, field, request } from "../client";

type SchedulerData = Awaited<ReturnType<typeof schedulerWorkspace>>;
type Rule = SchedulerRule & { id?: string };
const endpoint = "/api/admin/scheduler";
const days = [[1, "Senin"], [2, "Selasa"], [3, "Rabu"], [4, "Kamis"], [5, "Jumat"], [6, "Sabtu"], [0, "Minggu"]] as const;
const statusLabels = { queued: "Menunggu", running: "Terjadwal", published: "Terbit", dispatched: "Diterima webhook", failed: "Gagal", cancelled: "Dibatalkan" };

function taskNote(task: SchedulerData["tasks"][number]) {
  const date = dateLabel(task.dueAt.toISOString());
  if (task.status === "published" && task.message) {
    return task.message.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/, (value) => dateLabel(value)) + " WIB.";
  }
  if (task.status === "queued" || task.status === "running") {
    return task.message ? `${task.message} Jadwal awal ${date} WIB.` : `Menunggu jadwal tayang ${date} WIB.`;
  }
  return task.message ?? (task.status === "published" ? `Publikasi otomatis berhasil untuk jadwal ${date} WIB.`
    : task.status === "dispatched" ? "Webhook menerima permintaan posting sosial." : "Jadwal dibatalkan.");
}
const errors: Record<string, string> = {
  SCHEDULER_NO_SLOT: "Pilih jadwal mendatang dengan slot yang masih tersedia.",
  SCHEDULER_RULE_RUNNING: "Tunggu hingga pekerjaan yang sedang berjalan selesai.",
  SCHEDULER_RULE_INACTIVE: "Aktifkan rule sebelum memasukkan artikel.",
  SCHEDULER_ALREADY_QUEUED: "Artikel ini sudah ada dalam antrean terkait.",
  SCHEDULER_DRAFT_REQUIRED: "Pilih artikel berstatus draf.",
  SCHEDULER_PUBLISHED_REQUIRED: "Artikel harus sudah terbit saat posting sosial dijalankan.",
  SOCIAL_WEBHOOK_UNAVAILABLE: "Webhook posting sosial belum dikonfigurasi.",
};
const weekdays = [1, 2, 3, 4, 5];
const weekend = [0, 6];
function dayPreset(selected: number[]) {
  if (!selected.length) return "daily";
  if (selected.join() === weekdays.join()) return "weekday";
  if (selected.join() === weekend.join()) return "weekend";
  return "days";
}
const periods = { daily: "Harian", weekly: "Mingguan", monthly: "Bulanan", yearly: "Tahunan", once: "Tanggal & Waktu Spesifik" };
const emptyRule: Rule = { name: "", hour: 9, minute: 0, days: [], target: "publish", active: false, platforms: [], format: "post" };

function RuleForm({ rule, busy, setBusy, onSaved, onCancel }:
  { rule: Rule; busy: boolean; setBusy: (busy: boolean) => void; onSaved: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [target, setTarget] = useState(rule.target);
  const [preset, setPreset] = useState(dayPreset(rule.days));
  const [period, setPeriod] = useState(rule.schedule?.frequency ?? "daily");
  const [count, setCount] = useState(String(rule.schedule && rule.schedule.frequency !== "once" ? rule.schedule.slots.length : 1));
  const [platforms, setPlatforms] = useState(rule.platforms);
  const weekly = period === "weekly";
  const once = period === "once";
  const calendar = period === "monthly" || period === "yearly";
  const slotCount = once ? 1 : Math.min(maxRuleSlots, Math.max(1, Math.trunc(Number(count)) || 1));
  const eligibleDays = preset === "weekday" ? days.filter(([day]) => weekdays.includes(day))
    : preset === "weekend" ? days.filter(([day]) => weekend.includes(day)) : days;
  const [message, setMessage] = useState("");

  async function send(body: unknown) {
    setBusy(true);
    setMessage("");
    try {
      await request(endpoint, "POST", body);
      onSaved();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof ApiError ? errors[error.code] ?? error.message : "Scheduler belum dapat menyimpan perubahan.");
    } finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selectedDays = once || calendar ? [] : preset === "days" ? form.getAll("days").map(Number)
      : preset === "weekday" ? weekdays : preset === "weekend" ? weekend : [];
    if (!once && !calendar && preset === "days" && !selectedDays.length) {
      setMessage("Pilih setidaknya satu hari.");
      return;
    }
    const slots = Array.from({ length: slotCount }, (_, index) => ({
      hour: Number(form.get("hour" + index)), minute: Number(form.get("minute" + index)), day: Number(form.get("day" + index)),
      date: Number(form.get("date" + index)), month: Number(form.get("month" + index)),
    }));
    if (weekly && selectedDays.length && slots.some(({ day }) => !selectedDays.includes(day))) {
      setMessage("Hari slot mingguan harus sesuai frekuensi hari.");
      return;
    }
    const { hour, minute } = slots[0];
    const schedule = once ? { frequency: "once", date: form.get("date"), hour, minute }
      : weekly ? { frequency: "weekly", slots }
      : { frequency: period, slots };
    void send({ action: "save", id: rule.id, rule: {
      name: form.get("name"), hour, minute, schedule,
      days: selectedDays, active: form.has("active"), target, platforms: target === "social" ? platforms : [], format: form.get("format") ?? "post",
    } });
  }

  return <>
    <form onSubmit={save} className="space-y-3">
      <label className="block">Nama rule<input name="name" className={field} defaultValue={rule.name} maxLength={80} required /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Frekuensi posting<select className={field} value={period} onChange={(event) => setPeriod(event.target.value as keyof typeof periods)}>
          {Object.entries(periods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Jumlah kali<input className={field} type="number" min={1} max={once ? 1 : maxRuleSlots}
          value={once ? "1" : count} disabled={once} onChange={(event) => setCount(event.target.value)} required /></label>
      </div>
      {!once && !calendar && <>
        <label className="block">Frekuensi hari<select className={field} value={preset} onChange={(event) => setPreset(event.target.value)}>
          <option value="daily">Setiap Hari</option><option value="weekday">Weekday</option>
          <option value="weekend">Weekend</option><option value="days">Pilih Hari Tertentu</option>
        </select></label>
        {preset !== "daily" && <fieldset className="flex flex-wrap gap-3" key={preset}><legend className="mb-1 text-sm">Hari</legend>
          {days.map(([number, label]) => <label key={number} className="flex items-center gap-1 text-sm">
            <input type="checkbox" name="days" value={number} disabled={preset !== "days"}
              defaultChecked={preset === "weekday" ? weekdays.includes(number) : preset === "weekend" ? weekend.includes(number) : rule.days.includes(number)} />{label}
          </label>)}
        </fieldset>}
      </>}
      {once && <label className="block">Tanggal (WIB)<input className={field} name="date" type="date"
        defaultValue={rule.schedule?.frequency === "once" ? rule.schedule.date : undefined} required /></label>}
      {Array.from({ length: slotCount }, (_, index) => {
        const time = rule.schedule && rule.schedule.frequency !== "once" ? rule.schedule.slots[index] : rule.schedule;
        const day = time && "day" in time && typeof time.day === "number" ? time.day : eligibleDays[index % eligibleDays.length][0];
        return <fieldset key={index} className="grid grid-cols-2 gap-3">
          {slotCount > 1 && <legend className="text-sm text-muted">Slot {index + 1}</legend>}
          {weekly && <label className="col-span-2">Hari slot {index + 1}<select key={preset} name={"day" + index} className={field} defaultValue={day}>
            {eligibleDays.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>}
          {period === "yearly" && <label>Bulan<input type="number" min={1} max={12} name={"month" + index} className={field}
            required defaultValue={time && "month" in time && typeof time.month === "number" ? time.month : (index % 12) + 1} /></label>}
          {calendar && <label>Tanggal<input type="number" min={1} max={31} name={"date" + index} className={field}
            required defaultValue={time && "date" in time && typeof time.date === "number" ? time.date : (index % 28) + 1} /></label>}
          <label>Jam (WIB)<input className={field} name={"hour" + index} type="number" min={0} max={23} defaultValue={time?.hour ?? (index ? (rule.hour + index) % 24 : rule.hour)} required /></label>
          <label>Menit<input className={field} name={"minute" + index} type="number" min={0} max={59} defaultValue={time?.minute ?? rule.minute} required /></label>
        </fieldset>;
      })}
      <label className="block">Target<select className={field} value={target} onChange={(e) => setTarget(e.target.value === "social" ? "social" : "publish")}>
        <option value="publish">Publikasi artikel terjadwal</option><option value="social">Auto-share media sosial</option>
      </select></label>
      {target === "social" && <>
        <fieldset><legend className="mb-2 text-sm">Platform</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-2">
          {(Object.entries(socialPlatforms) as [SocialPlatform, string][]).map(([id, label]) => {
            const selected = platforms.includes(id);
            return <Button key={id} variant="outline" className={`relative px-2 ${selected ? "border-accent bg-[var(--color-hover)] text-accent" : ""}`}
              aria-pressed={selected} aria-label={label} title={label}
              onClick={() => setPlatforms((current) => selected ? current.filter((item) => item !== id) : [...current, id])}>
              <SocialIcon name={id} />{selected && <span className="absolute right-0.5 top-0.5"><Icon name="check" small /></span>}
            </Button>;
          })}
          </div>
        </fieldset>
        <label className="block">Format<select className={field} name="format" defaultValue={rule.format}>
          <option value="post">Postingan</option><option value="story">Story</option><option value="both">Postingan &amp; Story</option>
        </select></label>
      </>}
      <label className="flex items-center gap-2"><input name="active" type="checkbox" defaultChecked={rule.active} /> Aktif</label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>Simpan rule</Button>
        <Button variant="outline" onClick={onCancel} disabled={busy}>Batal</Button>
      </div>
    </form>
    {message && <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">{message}</p>}
  </>;
}

function ruleSummary(rule: SchedulerData["rules"][number]) {
  const { schedule } = rule;
  const name = (day: number) => days.find(([value]) => value === day)?.[1];
  const time = ({ hour, minute }: { hour: number; minute: number }) =>
    [hour, minute].map((value) => String(value).padStart(2, "0")).join(":");
  if (schedule?.frequency === "once") return {
    frequency: "Sekali",
    day: new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(schedule.date + "T00:00:00+07:00")),
    times: [time(schedule)],
  };
  const slots = schedule?.slots ?? [rule];
  const weekly = schedule?.frequency === "weekly";
  return {
    frequency: periods[schedule?.frequency ?? "daily"] + " · " + slots.length + "×",
    day: weekly ? [...new Set(schedule.slots.map((slot) => name(slot.day)))].join(", ") :
      schedule?.frequency === "monthly" || schedule?.frequency === "yearly" ? "Sesuai tanggal slot" :
      rule.days.length ? rule.days.map((day) => name(day)).join(", ") : "Setiap hari",
    times: slots.map((slot) => "day" in slot && typeof slot.day === "number" ? name(slot.day) + " " + time(slot) :
      "date" in slot ? ("month" in slot ? slot.date + "/" + slot.month : String(slot.date)) + " · " + time(slot) : time(slot)),
  };
}

export function SchedulerPanel({ rules, articles, tasks, socialAvailable }: SchedulerData) {
  const removal = useUndoDelete();
  const { confirmDelete, confirmation } = useConfirmDelete();
  const router = useRouter();
  const { refresh: refreshNotifications } = useNotifications();
  const [editing, setEditing] = useState<Rule>();
  const [assigning, setAssigning] = useState<SchedulerData["rules"][number]>();
  const [hidden, setHidden] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const [assignmentError, setAssignmentError] = useState("");
  const locked = busy || removal.waiting;
  const articlesFor = (target: SchedulerRule["target"]) => articles.filter(({ status }) => target === "publish" ? status === "draft" : status !== "draft");
  const candidates = assigning ? articlesFor(assigning.target) : [];

  function queue(rule: SchedulerData["rules"][number]) {
    if (locked) return;
    setHidden(rule.id);
    setStatus(undefined);
    removal.queue("Rule Scheduler akan dihapus.", () => {
      setBusy(true);
      void request(endpoint, "POST", { action: "delete", id: rule.id }).then(() => {
        setStatus({ text: "Rule dihapus." });
        router.refresh();
      }, (error: Error) => {
        setHidden(undefined);
        setStatus({ text: error instanceof ApiError ? errors[error.code] ?? error.message : error.message, error: true });
      }).finally(() => setBusy(false));
    }, () => { setHidden(undefined); setStatus({ text: "Penghapusan dibatalkan." }); });
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assigning) return;
    const postId = new FormData(event.currentTarget).get("postId");
    setBusy(true);
    setAssignmentError("");
    setStatus(undefined);
    try {
      await request(endpoint, "POST", { action: "assign", id: assigning.id, postId });
      void refreshNotifications();
      setAssigning(undefined);
      setStatus({ text: "Artikel masuk antrean untuk slot berikutnya." });
      router.refresh();
    } catch (error) {
      setAssignmentError(error instanceof ApiError ? errors[error.code] ?? error.message : "Artikel belum dapat dijadwalkan.");
    } finally { setBusy(false); }
  }

  const visibleRules = rules.filter(({ id }) => id !== hidden);
  return <div className="space-y-4">
    {confirmation}
    {removal.toast}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted">Artikel masuk ke slot berikutnya. Semua waktu memakai WIB.</p>
      <Button className="ml-auto" onClick={() => setEditing(emptyRule)} disabled={locked}><Icon name="plus" />Tambah rule</Button>
    </div>
    {!socialAvailable && <p className="text-sm text-muted">Webhook posting sosial belum dikonfigurasi.</p>}
    {status && <p role={status.error ? "alert" : "status"} className={status.error ? "text-[var(--color-danger)]" : "text-muted"}>{status.text}</p>}
    <Table>
      <thead><tr><TableHeading center icon="list">Nama Rule</TableHeading><TableHeading center icon="history">Frekuensi</TableHeading>
        <TableHeading center icon="calendar">Hari</TableHeading><TableHeading center icon="history">Waktu (WIB)</TableHeading>
        <TableHeading center icon="publish">Target</TableHeading><TableHeading center icon="filter">Status</TableHeading><TableHeading icon="options">Actions</TableHeading>
      </tr></thead>
      <tbody>{visibleRules.map((rule) => {
        const summary = ruleSummary(rule);
        return <tr key={rule.id}>
          <th scope="row" className="text-center">{rule.name}</th>
          <td className="whitespace-nowrap text-center">{summary.frequency}</td><td className="text-center">{summary.day}</td>
          <td className="whitespace-nowrap text-center">{summary.times.map((time) => <span className="block" key={time}>{time}</span>)}</td>
          <td className="text-center">{rule.target === "publish" ? "Publikasi" : "Posting sosial"}</td>
          <td className="text-center"><StatusBadge tone={rule.active ? "green" : "gray"}>{rule.active ? "Aktif" : "Nonaktif"}</StatusBadge></td>
          <td><div className="flex justify-start gap-1">
            <RowAction icon="calendar" label={"Jadwalkan artikel · " + rule.name}
              disabled={locked || !rule.active || !articlesFor(rule.target).length || (rule.target === "social" && !socialAvailable)}
              onClick={() => { setAssignmentError(""); setAssigning(rule); }} />
            <RowAction icon="edit" label={"Edit rule · " + rule.name} disabled={locked} onClick={() => setEditing(rule)} />
            <RowAction icon="trash" label={"Hapus rule · " + rule.name} disabled={locked} onClick={() => confirmDelete({
              description: `Hapus rule “${rule.name}” dan batalkan antreannya?`, onConfirm: () => queue(rule),
            })} />
          </div></td>
        </tr>;
      })}</tbody>
    </Table>
    {!visibleRules.length && <p className="text-sm text-muted">Belum ada rule.</p>}
    <Modal open={!!editing} dismissible={!busy} onOpenChange={(open) => { if (!open) setEditing(undefined); }}
      title={editing?.id ? "Edit Rule" : "Tambah rule"} description="Atur frekuensi, waktu dan target Scheduler.">
      {editing && <RuleForm key={editing.id ?? "new"} rule={editing} busy={busy} setBusy={setBusy} onCancel={() => setEditing(undefined)}
        onSaved={() => { setEditing(undefined); setHidden(undefined); setStatus({ text: "Rule disimpan." }); }} />}
    </Modal>
    <Modal open={!!assigning} onOpenChange={(open) => { if (!open) setAssigning(undefined); }} dismissible={!busy}
      title="Jadwalkan Artikel" description={assigning ? "Rule " + assigning.name : "Pilih artikel untuk rule ini."}>
      {assigning && (candidates.length ? <form className="space-y-3" onSubmit={(event) => void assign(event)}>
        <label className="block">Artikel<select name="postId" aria-label="Artikel" className={field} defaultValue="" required>
          <option value="" disabled>Pilih artikel</option>
          {candidates.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select></label>
        {assignmentError && <p role="alert" className="text-sm text-[var(--color-danger)]">{assignmentError}</p>}
        <Button type="submit" disabled={busy}>Jadwalkan artikel</Button>
      </form> : <p className="text-sm text-muted">Belum ada artikel yang dapat dijadwalkan pada rule ini.</p>)}
    </Modal>
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-display text-lg font-semibold">Antrean scheduler</h2>
      <Button variant="outline" onClick={() => router.refresh()}><Icon name="refresh" />Segarkan</Button>
    </div>
    {tasks.length ? <Table><thead><tr><TableHeading icon="articles">Artikel</TableHeading><TableHeading icon="list">Rule</TableHeading><TableHeading icon="history">Waktu (WIB)</TableHeading><TableHeading icon="filter">Status</TableHeading><TableHeading icon="compose">Catatan</TableHeading></tr></thead>
      <tbody>{tasks.map((task) => <tr key={task.id}>
        <td>{task.title}</td><td>{task.ruleName ?? (task.target === "social" ? "Posting sosial" : task.status === "cancelled" ? "Publikasi" : "Jadwal langsung")}</td>
        <td>{dateLabel(task.dueAt.toISOString())}</td>
        <td><StatusBadge tone={task.status === "failed" ? "red" : task.status === "cancelled" ? "gray" :
          task.status === "queued" || task.status === "running" ? "amber" : "green"}>{statusLabels[task.status]}</StatusBadge></td>
        <td className="min-w-56 text-muted">{taskNote(task)}</td>
      </tr>)}</tbody>
    </Table> : <p className="text-sm text-muted">Belum ada pekerjaan scheduler.</p>}
  </div>;
}
