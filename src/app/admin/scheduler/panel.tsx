"use client";

import { CalendarDays, LayoutTemplate, ListChecks, ListOrdered } from "lucide-react";

import { SingleSelect } from "@/components/ui/single-select";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { lazy, Suspense, useEffect, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { SocialIcon } from "@/components/ui/social-icon";
import { localDate } from "../posts/editor/model";
import { SegmentedTabs, TabPanel } from "../ui/animated-tabs";
import { TableSkeleton } from "../ui/skeleton";
import { CollectionTable } from "../ui/list";
import { Action, Check } from "../ui/controls";
import { LoadState } from "../ui/feedback";

import { StatusBadge } from "../status-badge";
import { RowAction, TableHeading } from "../data-controls";
import { Card } from "@/components/ui/surface";
import { maxRuleSlots, nextRuleSlot, ruleInput, socialPlatforms, type SocialPlatform, type SchedulerRule } from "@/lib/scheduler-input";
import type { schedulerWorkspace } from "@/server/services/scheduler";
import { useNotifications } from "../notifications/state";
import { useUndoDelete } from "../undo-delete";
import { useConfirmDelete } from "../confirm-delete";
import { ApiError, dateLabel, request, selectAlignedField } from "../client";

const Calendar = lazy(() => import("../ui/calendar"));

type SchedulerData = Awaited<ReturnType<typeof schedulerWorkspace>>;
type Rule = SchedulerRule & { id?: string; templateNumber?: number | null };
const endpoint = "/api/admin/scheduler";
const days = [[1, "Senin"], [2, "Selasa"], [3, "Rabu"], [4, "Kamis"], [5, "Jum'at"], [6, "Sabtu"], [0, "Minggu"]] as const;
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
  SCHEDULER_TEMPLATE: "Template bawaan tetap tersedia dan dapat diedit.",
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
  const [preset, setPreset] = useState<string>(rule.dayMode ?? dayPreset(rule.days));
  const [period, setPeriod] = useState(rule.schedule?.frequency ?? "daily");
  const schedule = rule.schedule;
  const monthGroups = new Map<string, { hour: number; minute: number; dates: number[] }>();
  if (schedule?.frequency === "monthly") for (const { hour, minute, date } of schedule.slots) {
    const key = hour + ":" + minute;
    const group = monthGroups.get(key);
    if (group) group.dates.push(date);
    else monthGroups.set(key, { hour, minute, dates: [date] });
  }
  const monthlyTimes = [...monthGroups.values()];
  const initialSlots = schedule?.frequency === "monthly" ? monthlyTimes :
    schedule?.frequency === "once" ? schedule.slots ?? [schedule] : schedule?.slots ?? [];
  const [count, setCount] = useState(String(initialSlots.length || 1));
  const [monthDates, setMonthDates] = useState<number[][]>(() => monthlyTimes.map(({ dates }) => dates));
  const [platforms, setPlatforms] = useState(rule.platforms);
  const weekly = period === "weekly";
  const once = period === "once";
  const calendar = period === "monthly" || period === "yearly";
  const slotCount = Math.min(maxRuleSlots, Math.max(1, Math.trunc(Number(count)) || 1));
  const eligibleDays = preset === "weekday" ? days.filter(([day]) => weekdays.includes(day))
    : preset === "weekend" ? days.filter(([day]) => weekend.includes(day)) : days;
  const [message, setMessage] = useState("");

  const [preview, setPreview] = useState<Date[]>();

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
    const previewing = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "preview";
    const form = new FormData(event.currentTarget);
    setPreview(undefined);
    setMessage("");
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
    const monthlySlots = period === "monthly" ? slots.flatMap(({ hour, minute }, index) =>
      (monthDates[index] ?? [1]).map((date) => ({ hour, minute, date }))) : [];
    if (period === "monthly" && (slots.some((_, index) => monthDates[index]?.length === 0) || monthlySlots.length > maxRuleSlots)) {
      setMessage("Pilih tanggal dengan total maksimal 60 slot per bulan.");
      return;
    }
    const schedule = once ? { frequency: "once", date: form.get("date"), hour, minute,
      ...(slots.length > 1 && { slots: slots.map(({ hour, minute }) => ({ hour, minute })) }) }
      : period === "monthly" ? { frequency: "monthly", slots: monthlySlots }
      : { frequency: period, slots };
    const input = {
      name: form.get("name"), hour, minute, schedule,
      dayMode: once || calendar ? null : preset, days: selectedDays, active: form.has("active"), target, platforms: target !== "publish" ? platforms : [], format: form.get("format") ?? "post",
    };
    if (!previewing) { void send({ action: "save", id: rule.id, rule: input }); return; }
    const parsed = ruleInput.safeParse(input);
    if (!parsed.success) { setMessage("Periksa hari, jam, dan platform sebelum melihat pratinjau."); return; }
    const upcoming: Date[] = [];
    let after = new Date();
    for (let index = 0; index < 5; index++) {
      const next = nextRuleSlot(parsed.data, after);
      if (!next) break;
      upcoming.push(next);
      after = next;
    }
    setPreview(upcoming);
  }

  return <>
    <form onSubmit={save} onChange={() => setPreview(undefined)} className="space-y-4 text-sm">
      <label className="block min-w-0 font-medium">Nama rule<input name="name" className={`${selectAlignedField} mt-1.5`} defaultValue={rule.name} maxLength={80} required /></label>
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
        <label className="min-w-0 font-medium">Frekuensi posting<SingleSelect variant="surface" data-testid="scheduler-period-select" className="mt-1.5 block min-w-0 font-normal" value={period} onValueChange={nextValue => setPeriod(nextValue as keyof typeof periods)}>
          {Object.entries(periods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </SingleSelect></label>
        <label className="min-w-0 font-medium">Jumlah kali<input className={`${selectAlignedField} mt-1.5`} type="number" min={1} max={maxRuleSlots}
          value={count} onChange={(event) => setCount(event.target.value)} required /></label>
      </div>
      {!once && !calendar && <>
        <label className="block min-w-0 font-medium">Frekuensi hari<SingleSelect variant="surface" data-testid="scheduler-day-preset-select" className="mt-1.5 block min-w-0 font-normal" value={preset} onValueChange={nextValue => setPreset(nextValue)}>
          <option value="daily">Setiap Hari</option><option value="weekday">Weekday</option>
          <option value="weekend">Weekend</option><option value="days">Pilih Hari Tertentu</option>
        </SingleSelect></label>
        {preset !== "daily" && <fieldset className="flex flex-wrap gap-3" key={preset}><legend className="mb-1 text-sm">Hari</legend>
          {days.map(([number, label]) => <label key={number} className="flex items-center gap-1 text-sm">
            <input type="checkbox" className="size-4 accent-accent" name="days" value={number} disabled={preset !== "days"}
              defaultChecked={preset === "weekday" ? weekdays.includes(number) : preset === "weekend" ? weekend.includes(number) : rule.days.includes(number)} />{label}
          </label>)}
        </fieldset>}
      </>}
      {once && <label className="block min-w-0 font-medium">Tanggal (WIB)<input className={`${selectAlignedField} mt-1.5`} name="date" type="date"
        defaultValue={rule.schedule?.frequency === "once" ? rule.schedule.date : undefined} required /></label>}
      {Array.from({ length: slotCount }, (_, index) => {
        const time = initialSlots[index];
        const day = time && "day" in time && typeof time.day === "number" ? time.day : eligibleDays[index % eligibleDays.length][0];
        return <fieldset key={index} className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
          {slotCount > 1 && <legend className="text-sm text-muted">Slot {index + 1}</legend>}
          {weekly && <label className="min-w-0 font-medium sm:col-span-2">Hari slot {index + 1}<SingleSelect variant="surface" key={preset} name={"day" + index} className="mt-1.5 block min-w-0 font-normal" defaultValue={day}>
            {eligibleDays.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SingleSelect></label>}
          {period === "monthly" && <fieldset className="min-w-0 rounded-md border border-rule p-2 sm:col-span-2">
            <legend className="px-1 text-sm font-semibold">Tanggal</legend>
            <div className="grid grid-cols-7 gap-1 sm:grid-cols-11">
              {Array.from({ length: 31 }, (_, index) => index + 1).map((date) => {
                const selected = (monthDates[index] ?? [1]).includes(date);
                return <Button key={date} variant={selected ? "default" : "outline"} className="min-w-0 px-1"
                  aria-pressed={selected} onClick={() => {
                    setPreview(undefined);
                    setMonthDates((current) => {
                      const next = [...current];
                      const dates = current[index] ?? [1];
                      next[index] = dates.includes(date) ? dates.filter((item) => item !== date) : [...dates, date].sort((a, b) => a - b);
                      return next;
                    });
                  }}>{date}</Button>;
              })}
            </div>
          </fieldset>}
          {period === "yearly" && <label className="min-w-0 font-medium">Bulan<input type="number" min={1} max={12} name={"month" + index} className={`${selectAlignedField} mt-1.5`}
            required defaultValue={time && "month" in time && typeof time.month === "number" ? time.month : (index % 12) + 1} /></label>}
          {period === "yearly" && <label className="min-w-0 font-medium">Tanggal<input type="number" min={1} max={31} name={"date" + index} className={`${selectAlignedField} mt-1.5`}
            required defaultValue={time && "date" in time && typeof time.date === "number" ? time.date : (index % 28) + 1} /></label>}
          <label className="min-w-0 font-medium">Jam (WIB)<input className={`${selectAlignedField} mt-1.5`} name={"hour" + index} type="number" min={0} max={23} defaultValue={time?.hour ?? (index ? (rule.hour + index) % 24 : rule.hour)} required /></label>
          <label className="min-w-0 font-medium">Menit<input className={`${selectAlignedField} mt-1.5`} name={"minute" + index} type="number" min={0} max={59} defaultValue={time?.minute ?? rule.minute} required /></label>
        </fieldset>;
      })}
      <Action variant="secondary" className="h-9 !min-h-9" disabled={busy || slotCount >= maxRuleSlots} onClick={() => {
        setPreview(undefined);
        setCount(String(slotCount + 1));
      }}>Tambah jam</Action>
      <label className="block min-w-0 font-medium">Target<SingleSelect variant="surface" data-testid="scheduler-target-select" className="mt-1.5 block min-w-0 font-normal" value={target} onValueChange={nextValue => setTarget(nextValue as Rule["target"])}>
        <option value="publish">Publikasi Artikel Terjadwal</option><option value="social">Posting Sosial Media</option><option value="both">Keduanya</option>
      </SingleSelect></label>
      {target !== "publish" && <>
        <fieldset><legend className="mb-2 text-sm">Platform</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-2">
          {(Object.entries(socialPlatforms) as [SocialPlatform, string][]).map(([id, label]) => {
            const selected = platforms.includes(id);
            return <Button key={id} variant="outline" className={`relative px-2 ${selected ? "border-accent bg-[var(--color-hover)] text-accent" : ""}`}
              aria-pressed={selected} aria-label={label} title={label}
              onClick={() => {
                setPreview(undefined);
                setPlatforms(current => selected ? current.filter(item => item !== id) : [...current, id]);
              }}>
              <SocialIcon name={id} />{selected && <span className="absolute right-0.5 top-0.5"><Icon name="check" small /></span>}
            </Button>;
          })}
          </div>
        </fieldset>
        <label className="block min-w-0 font-medium">Format<SingleSelect variant="surface" data-testid="scheduler-format-select" className="mt-1.5 block min-w-0 font-normal" name="format" defaultValue={rule.format}>
          <option value="post">Postingan</option><option value="story">Story</option><option value="both">Postingan &amp; Story</option>
        </SingleSelect></label>
      </>}
      <fieldset><legend className="mb-1 text-sm font-medium">Status</legend>
        <label className="flex items-center gap-2"><input name="active" type="checkbox" className="size-4 accent-accent" defaultChecked={rule.active} /> Aktif</label>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Action type="submit" className="h-10 !min-h-0" loading={busy}>Simpan rule</Action>
        <Action type="submit" value="preview" className="h-10 !min-h-0" variant="secondary" disabled={busy}>Pratinjau jadwal</Action>
        <Button variant="outline" className="h-10 rounded-lg" onClick={onCancel} disabled={busy}>Batal</Button>
      </div>
    </form>
    {preview && <div role="status" className="mt-3 rounded-panel border border-rule bg-ui-surface-2 p-4 text-sm">
      <p className="font-semibold">Slot berikutnya (WIB)</p>
      {preview.length ? <ol className="mt-2 list-inside list-decimal">{preview.map(date =>
        <li key={date.toISOString()}>{dateLabel(date.toISOString())}</li>)}</ol> : <p>Tidak ada slot mendatang.</p>}
    </div>}
    {message && <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">{message}</p>}
  </>;
}

function ruleSummary(rule: SchedulerData["rules"][number]) {
  const { schedule } = rule;
  const name = (day: number) => days.find(([value]) => value === day)?.[1];
  const time = ({ hour, minute }: { hour: number; minute: number }) =>
    [hour, minute].map((value) => String(value).padStart(2, "0")).join(":");
  if (schedule?.frequency === "once") return {
    frequency: periods.once + " · " + (schedule.slots?.length ?? 1) + "×",
    day: new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(schedule.date + "T00:00:00+07:00")),
    times: (schedule.slots ?? [schedule]).map(time),
  };
  const slots = schedule?.slots ?? [rule];
  const weekly = schedule?.frequency === "weekly";
  const dayLabel = rule.dayMode === "weekday" ? "Weekday" : rule.dayMode === "weekend" ? "Weekend" : rule.dayMode === "daily" ? "Setiap Hari" : "";
  const timesPerPeriod = schedule?.frequency === "monthly" ? new Set(schedule.slots.map(time)).size : slots.length;
  return {
    frequency: periods[schedule?.frequency ?? "daily"] + " · " + timesPerPeriod + "×",
    day: weekly ? [dayLabel, [...new Set(schedule.slots.map((slot) => name(slot.day)))].join(", ")].filter(Boolean).join(" · ") :
      schedule?.frequency === "monthly" ? [...new Set(schedule.slots.map(({ date }) => date))].join(" & ") :
      schedule?.frequency === "yearly" ? "Sesuai tanggal slot" :
      rule.days.length ? rule.days.map((day) => name(day)).join(", ") : "Setiap hari",
    times: slots.map((slot) => "day" in slot && typeof slot.day === "number" ? name(slot.day) + " " + time(slot) :
      "date" in slot ? ("month" in slot ? slot.date + "/" + slot.month : String(slot.date)) + " · " + time(slot) : time(slot)),
  };
}

type View = "rules" | "queue" | "calendar" | "templates";

export function SchedulerPanel({ rules, articles, tasks, socialAvailable, focus, taskId, serverNow }: SchedulerData & {
  focus?: string; taskId?: string; serverNow: string;
}) {
  const [choice, setChoice] = useState<{ key: string; view: View }>();
  const key = (focus ?? "") + ":" + (taskId ?? "");
  const view = choice?.key === key ? choice.view : focus || taskId ? "queue" : "rules";
  const [refreshing, startRefresh] = useTransition();
  const [day, setDay] = useState(localDate(serverNow).slice(0, 10));
  const [month, setMonth] = useState(day.slice(0, 7));
  useEffect(() => {
    if (view !== "queue" || (!focus && !taskId)) return;
    document.querySelector<HTMLElement>("[data-scheduler-focused]")?.scrollIntoView({ block: "center" });
  }, [focus, taskId, view]);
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
  const locked = busy || refreshing || removal.waiting;
  const articlesFor = (target: SchedulerRule["target"]) => articles.filter(({ status }) => target === "social" ? status !== "draft" : status === "draft");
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

  async function setRuleActive(rule: SchedulerData["rules"][number], active: boolean) {
    if (locked || active === rule.active) return;
    setBusy(true);
    setStatus(undefined);
    try {
      const input = ruleInput.parse({ ...rule, active });
      await request(endpoint, "POST", { action: "save", id: rule.id, rule: input });
      setStatus({ text: active ? "Rule diaktifkan." : "Rule dinonaktifkan." });
      startRefresh(() => router.refresh());
    } catch (error) {
      setStatus({ text: error instanceof ApiError ? errors[error.code] ?? error.message : "Status rule belum dapat diperbarui.", error: true });
    } finally { setBusy(false); }
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assigning || busy) return;
    const postId = new FormData(event.currentTarget).get("postId");
    setBusy(true);
    setAssignmentError("");
    setStatus(undefined);
    try {
      await request(endpoint, "POST", { action: "assign", id: assigning.id, postId });
      void refreshNotifications();
      setAssigning(undefined);
      setChoice({ key, view: "queue" });
      setStatus({ text: "Artikel masuk antrean untuk slot berikutnya." });
      router.refresh();
    } catch (error) {
      setAssignmentError(error instanceof ApiError ? errors[error.code] ?? error.message : "Artikel belum dapat dijadwalkan.");
    } finally { setBusy(false); }
  }

  const visibleRules = rules.filter(({ id }) => id !== hidden);
  const templates = visibleRules.filter(rule => rule.templateNumber && !rule.active);
  const personal = visibleRules.filter(rule => !rule.templateNumber || rule.active);
  const dayTasks = tasks.filter(task => localDate(task.dueAt.toISOString()).startsWith(day));
  const dayCounts = new Map<string, number>();
  if (view === "calendar") for (const task of tasks) {
    const date = localDate(task.dueAt.toISOString()).slice(0, 10);
    dayCounts.set(date, (dayCounts.get(date) ?? 0) + 1);
  }
  const orderedTasks = tasks.toSorted((a, b) => Number(b.status === "failed") - Number(a.status === "failed"));

  function ruleActions(rule: SchedulerData["rules"][number]) {
    return <div className="flex flex-wrap gap-1">
      <RowAction icon="calendar" label={"Jadwalkan artikel · " + rule.name}
        disabled={locked || !rule.active || !articlesFor(rule.target).length || (rule.target !== "publish" && !socialAvailable)}
        onClick={() => { setAssignmentError(""); setAssigning(rule); }} />
      <RowAction icon="edit" label={"Edit rule · " + rule.name} disabled={locked} onClick={() => setEditing(rule)} />
      {!rule.templateNumber && <RowAction icon="trash" label={"Hapus rule · " + rule.name} disabled={locked} onClick={() => confirmDelete({
        description: `Hapus rule “${rule.name}” dan batalkan antreannya?`, onConfirm: () => queue(rule),
      })} />}
    </div>;
  }

  return <div className="min-w-0 space-y-4">
    {confirmation}
    {removal.toast}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-sm text-muted">Artikel masuk ke slot berikutnya. Semua waktu memakai WIB.</p>
        <StatusBadge tone={socialAvailable ? "green" : "amber"}>{socialAvailable ? "Webhook sosial tersedia" : "Webhook sosial belum dikonfigurasi"}</StatusBadge>
      </div>
      <Action data-tour="scheduler-add" onClick={() => setEditing(emptyRule)} disabled={locked}><Icon name="plus" />Tambah rule</Action>
    </div>
    <SegmentedTabs data-tour="scheduler-tabs" group="scheduler-view" label="Tampilan Scheduler" value={view} items={([
      { id: "rules", label: "Aturan saya", icon: ListChecks, count: personal.length }, { id: "queue", label: "Antrean", icon: ListOrdered, count: tasks.length },
      { id: "calendar", label: "Kalender", icon: CalendarDays }, { id: "templates", label: "Template", icon: LayoutTemplate, count: templates.length },
    ] as const).map(item => ({ ...item, onSelect: () => setChoice({ key, view: item.id }) }))} />
    <TabPanel group="scheduler-view" value={view}>
    {status && <p role={status.error ? "alert" : "status"} className={status.error ? "text-ui-danger" : "text-muted"}>{status.text}</p>}
    {view === "rules" && (personal.length ? <div data-tour="scheduler-list" className="grid gap-3 xl:grid-cols-2">{personal.map(rule => {
      const summary = ruleSummary(rule);
      const next = rule.active ? nextRuleSlot(rule, new Date(serverNow)) : undefined;
      return <Card key={rule.id} className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="break-words text-lg font-semibold">{rule.name}</h2>
          <StatusBadge tone={rule.active ? "green" : "gray"}>{rule.active ? "Aktif" : "Nonaktif"}</StatusBadge>
        </div>
        <dl className="grid gap-2 text-sm">
          <div><dt className="text-muted">Frekuensi dan hari</dt><dd>{summary.frequency} · {summary.day}</dd></div>
          <div><dt className="text-muted">Waktu (WIB)</dt><dd className="flex flex-wrap gap-1">{summary.times.map((time, index) =>
            <span className="rounded-control bg-ui-surface-2 px-2 py-1 tabular-nums" key={index}>{time}</span>)}</dd></div>
          <div><dt className="text-muted">Target</dt><dd>{rule.target === "both" ? "Publikasi dan sosial" : rule.target === "publish" ? "Publikasi" : "Posting sosial"}</dd></div>
          {rule.active && <div><dt className="text-muted">Slot sesuai aturan</dt><dd>{next ? dateLabel(next.toISOString()) + " WIB" : "Tidak ada slot mendatang"}</dd></div>}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2">
          <Check label="Aktif" aria-label={"Aktifkan rule " + rule.name} immediate checked={rule.active}
            disabled={locked} onChange={event => void setRuleActive(rule, event.target.checked)} />
          {ruleActions(rule)}
        </div>
      </Card>;
    })}</div> : <LoadState empty="Belum ada aturan. Buat aturan atau mulai dari template."
      action={<Action variant="secondary" onClick={() => setChoice({ key, view: "templates" })}>Lihat template</Action>} />)}
    {view === "templates" && (templates.length ? Object.entries(periods).map(([frequency, label]) => {
      const group = templates.filter(rule => (rule.schedule?.frequency ?? "daily") === frequency);
      return group.length ? <section key={frequency} className="space-y-2">
        <h2 className="text-lg font-semibold">{label}</h2>
        <ul className="divide-y divide-rule rounded-panel border border-rule bg-card">{group.map(rule =>
          <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="min-w-0 break-words"><p className="font-semibold">{rule.name}</p>
              <p className="text-sm text-muted">{ruleSummary(rule).times.join(", ")} WIB</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <Action variant="secondary" disabled={locked} onClick={() => setEditing({ ...rule, id: undefined, templateNumber: undefined, active: true })}>Gunakan template</Action>
              {ruleActions(rule)}
            </div>
          </li>)}</ul>
      </section> : null;
    }) : <LoadState empty="Tidak ada template nonaktif." />)}
    {view === "calendar" && <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      <Card className="min-w-0">
        <Suspense fallback={<LoadState loading skeleton={<TableSkeleton rows={4} cols={3} />} />}>
          <Calendar month={month} move={setMonth} selected={day} choose={setDay} count={date => dayCounts.get(date) ?? 0} />
        </Suspense>
      </Card>
      <Card className="min-w-0 space-y-2">
        <h2 className="text-lg font-semibold">Antrean {day.split("-").reverse().join("/")} (WIB)</h2>
        <p className="text-sm text-muted">Kalender menampilkan pekerjaan yang tersedia di antrean.</p>
        {dayTasks.length ? <ul className="divide-y divide-rule">{dayTasks.map(task => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <Link href={`/admin/posts/${task.postId}`} className="break-words text-accent underline">{task.title}</Link>
          <StatusBadge tone={task.status === "failed" ? "red" : "gray"}>{statusLabels[task.status]}</StatusBadge>
        </li>)}</ul> : <LoadState empty="Tidak ada pekerjaan pada tanggal ini." />}
      </Card>
    </div>}
    <Modal open={!!editing} dismissible={!busy} onOpenChange={(open) => { if (!open) setEditing(undefined); }}
      testId="scheduler-rule-dialog" title={editing?.id ? "Edit Rule" : "Tambah rule"} description="Atur frekuensi, waktu dan target Scheduler.">
      {editing && <RuleForm key={editing.id ?? "new"} rule={editing} busy={busy} setBusy={setBusy} onCancel={() => setEditing(undefined)}
        onSaved={() => { setEditing(undefined); setHidden(undefined); setStatus({ text: "Rule disimpan." }); }} />}
    </Modal>
    <Modal open={!!assigning} onOpenChange={(open) => { if (!open) setAssigning(undefined); }} dismissible={!busy}
      title="Jadwalkan Artikel" description={assigning ? "Rule " + assigning.name : "Pilih artikel untuk rule ini."}>
      {assigning && (candidates.length ? <form className="space-y-3" onSubmit={(event) => void assign(event)}>
        <label className="block">Artikel<SingleSelect variant="surface" data-testid="scheduler-article-select" name="postId" aria-label="Artikel" className="mt-1.5 block min-w-0 font-normal" defaultValue="" required
          searchable>
          <option value="" disabled>Pilih artikel</option>
          {candidates.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </SingleSelect></label>
        {assignmentError && <p role="alert" className="text-sm text-[var(--color-danger)]">{assignmentError}</p>}
        <Action type="submit" loading={busy}>Jadwalkan artikel</Action>
      </form> : <p className="text-sm text-muted">Belum ada artikel yang dapat dijadwalkan pada rule ini.</p>)}
    </Modal>
    <section hidden={view !== "queue"} className="space-y-3"><div id="scheduler-queue" className="flex items-center justify-between gap-2">
      <h2 className="font-display text-lg font-semibold">Antrean scheduler</h2>
      <Action variant="secondary" loading={refreshing} onClick={() => startRefresh(() => router.refresh())}><Icon name="refresh" />Segarkan</Action>
    </div>
    <LoadState refreshing={refreshing} empty={!tasks.length ? "Belum ada pekerjaan Scheduler." : undefined}>{tasks.length > 0 && <CollectionTable data-tour="scheduler-list" label="Antrean Scheduler"><thead><tr><TableHeading icon="articles">Artikel</TableHeading><TableHeading icon="list">Rule</TableHeading><TableHeading icon="history">Waktu (WIB)</TableHeading><TableHeading icon="filter">Status</TableHeading><TableHeading icon="compose">Catatan</TableHeading></tr></thead>
      <tbody>{orderedTasks.map((task) => <tr key={task.id} data-scheduler-focused={(taskId ? taskId === task.id : focus === task.postId) || undefined} className="data-[scheduler-focused=true]:bg-[var(--color-hover)]">
        <td data-label="Artikel"><Link href={`/admin/posts/${task.postId}`} className="text-accent hover:underline">{task.title}</Link></td><td data-label="Rule">{task.ruleName ?? (task.target === "social" ? "Posting sosial" : task.status === "cancelled" ? "Publikasi" : "Jadwal langsung")}</td>
        <td data-label="Waktu (WIB)">{dateLabel(task.dueAt.toISOString())}</td>
        <td data-label="Status"><StatusBadge tone={task.status === "failed" ? "red" : task.status === "cancelled" ? "gray" :
          task.status === "queued" || task.status === "running" ? "amber" : "green"}>{statusLabels[task.status]}</StatusBadge></td>
        <td data-label="Catatan" className="text-muted md:min-w-44">{taskNote(task)}
          {task.status === "failed" && <Link href={`/admin/posts/${task.postId}`} className="block text-accent underline">
            {task.target === "social" ? "Buka artikel untuk jadwalkan ulang posting sosial" : "Buka artikel untuk jadwalkan ulang"}
          </Link>}</td>
      </tr>)}</tbody>
    </CollectionTable>}</LoadState></section>
    </TabPanel>
  </div>;
}
