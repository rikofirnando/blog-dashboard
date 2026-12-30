"use client";

import { RotateCcw, Save } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { SingleSelect } from "@/components/ui/single-select";
import { Card } from "@/components/ui/surface";
import { adSlots, defaultSize, type AdSettings } from "@/lib/ads-input";
import { selectAlignedField } from "../client";
import { SaveBar } from "../ui/controls";
import { useDashboardEnglish } from "../language";

const positions = ["top", "middle", "bottom", "right"] as const;
const englishPositions = { top: "Top", middle: "Middle", bottom: "Bottom", right: "Right" };
type Position = typeof positions[number];

function slotFields(ads: AdSettings) {
  return {
    enabled: ads.enabled, slots: ads.slots, empty: ads.empty,
    minimum: String(ads.minParagraphs), after: ads.afterParagraph?.toString() ?? "",
    interval: String(ads.interval), closeClicks: String(ads.closeClicks),
    rotation: ads.rotation, transition: ads.transition, pauseOnHover: ads.pauseOnHover,
    closeDelay: String(ads.closeDelay), frequencyCap: String(ads.frequencyCap),
  };
}

function SlotSwitch({ label, ...input }: ComponentProps<"input"> & { label: string }) {
  return <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm has-[:disabled]:cursor-not-allowed">
    <input {...input} type="checkbox" role="switch" className="ui-switch shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" />
    <span>{label}</span>
  </label>;
}

export function SlotSettings({ ads, busy, save }: {
  ads: AdSettings; busy: boolean; save: (data: object) => Promise<boolean>;
}) {
  const en = useDashboardEnglish();
  const [saved, setSaved] = useState(() => slotFields(ads));
  const [draft, setDraft] = useState(saved);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const labels = en ? englishPositions : adSlots;

  function change<Key extends keyof typeof draft>(key: Key, value: typeof draft[Key]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  function positionSwitch(key: "slots" | "empty", id: Position, label: string) {
    return <SlotSwitch id={key === "slots" ? "ads-slot-" + id : undefined} label={label} aria-label={label + ": " + labels[id]}
      checked={draft[key][id]} disabled={!draft.enabled || busy}
      onChange={event => change(key, { ...draft[key], [id]: event.currentTarget.checked })} />;
  }

  function numberField(key: "minimum" | "after" | "interval" | "closeClicks" | "closeDelay" | "frequencyCap", label: string,
    min: number, max: number, testId?: string, help?: string) {
    return <label className="block min-w-0 text-sm">
      <span className="mb-1.5 block font-medium">{label}</span>
      <input name={key} data-testid={testId} className={selectAlignedField + " rounded-lg"} type="number" min={min} max={max}
        required={key !== "after"} value={draft[key]} disabled={busy}
        placeholder={key === "after" ? (en ? "Automatic (50%)" : "Otomatis (50%)") : undefined}
        onChange={event => change(key, event.currentTarget.value)} />
      {help && <span className="mt-1.5 block text-xs text-muted">{help}</span>}
    </label>;
  }

  return <form className="min-w-0 space-y-6" onSubmit={async event => {
    event.preventDefault();
    if (!dirty || busy) return;
    const success = await save({ action: "settings", preferences: {
      enabled: draft.enabled, slots: draft.slots, empty: draft.empty,
      minParagraphs: Number(draft.minimum), afterParagraph: Number(draft.after) || undefined,
      interval: Number(draft.interval), closeClicks: Number(draft.closeClicks), rotation: draft.rotation,
      transition: draft.transition, pauseOnHover: draft.pauseOnHover,
      closeDelay: Number(draft.closeDelay), frequencyCap: Number(draft.frequencyCap),
    } });
    if (success) setSaved(draft);
  }}>
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <Card className="self-start space-y-4 !p-5 xl:sticky xl:top-20">
        <h2 className="text-lg font-semibold">{en ? "Slot layout" : "Letak slot"}</h2>
        <div className="grid grid-cols-[2fr_1fr] gap-2 rounded-lg bg-ui-surface-2 p-3">
          {(["top", "right", "middle", "bottom"] as const).map(id => {
            const enabled = draft.enabled && draft.slots[id];
            return <Button key={id} variant="outline" disabled={!draft.enabled || busy}
              className={`rounded-lg ${id === "right" ? "col-start-2 row-span-3 row-start-1" : "col-start-1"} ${enabled ? "border-accent" : "bg-[repeating-linear-gradient(135deg,transparent_0_5px,var(--ui-border)_5px_6px)] text-muted"}`}
              aria-label={labels[id] + (enabled ? "" : en ? " (hidden)" : " (tidak tampil)")}
              onClick={event => event.currentTarget.form?.querySelector<HTMLInputElement>("#ads-slot-" + id)?.focus()}>
              {labels[id]}
            </Button>;
          })}
        </div>
      </Card>
      <div className="grid min-w-0 gap-6">
        <Card className="min-w-0 space-y-4 !p-5">
          <h2 className="text-lg font-semibold">{en ? "Article slots" : "Slot artikel"}</h2>
          <SlotSwitch label={en ? "Show all ads" : "Tampilkan semua iklan"} name="enabled" checked={draft.enabled} disabled={busy}
            onChange={event => change("enabled", event.currentTarget.checked)} />
          <table role="table" data-testid="ads-vacancy-settings" aria-label={en ? "Slot visibility" : "Visibilitas slot"}
            className="w-full text-left text-sm max-sm:block max-sm:[&_tbody]:block [&_:is(th,td)]:sm:px-2 [&_:is(th,td)]:sm:py-2">
            <thead role="rowgroup" className="max-sm:sr-only">
              <tr className="border-b border-rule">
                <th scope="col">{en ? "Position" : "Posisi"}</th>
                <th scope="col">{en ? "Size" : "Ukuran"}</th>
                <th scope="col">{en ? "Show" : "Tampilkan"}</th>
                <th scope="col">{en ? 'Show “Ad space available”' : 'Tampilkan “Ruang iklan tersedia”'}</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-rule">
              {positions.map(id => <tr key={id} role="row" className="max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:gap-x-4 max-sm:py-3">
                <th scope="row" role="rowheader" className="font-medium">{labels[id]}</th>
                <td role="cell" className="text-muted">{defaultSize(id, false).replace("x", " × ")} px
                  {id !== "right" && <span className="block text-xs">{defaultSize(id, true).replace("x", " × ")} px ({en ? "mobile" : "ponsel"})</span>}
                </td>
                <td role="cell" className="max-sm:col-span-2 sm:[&_label>span]:sr-only">{positionSwitch("slots", id, en ? "Show slot" : "Tampilkan slot")}</td>
                <td role="cell" className="max-sm:col-span-2 sm:[&_label>span]:sr-only">{positionSwitch("empty", id, en ? 'Show “Ad space available”' : 'Tampilkan “Ruang iklan tersedia”')}</td>
              </tr>)}
            </tbody>
          </table>
        </Card>
        <Card className="space-y-4 !p-5">
          <h2 className="text-lg font-semibold">{en ? "Middle slot" : "Slot Tengah"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {numberField("after", en ? "After paragraph" : "Setelah paragraf ke-", 1, 10000, "ads-after-input")}
            {numberField("minimum", en ? "Minimum paragraphs" : "Minimal paragraf", 4, 10000, "ads-minimum-input")}
          </div>
        </Card>
        <Card className="space-y-4 !p-5">
          <h2 className="text-lg font-semibold">{en ? "Reader" : "Pembaca"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {numberField("frequencyCap", en ? "Impression limit per session" : "Batas tampil per sesi", 0, 100, undefined, en ? "0 = unlimited." : "0 = tanpa batas.")}
            {numberField("closeClicks", en ? "Clicks to close" : "Klik untuk menutup", 1, 20, undefined, en ? "One click is easier for readers." : "Satu klik lebih nyaman bagi pembaca.")}
            {numberField("closeDelay", en ? "Delay between clicks (seconds)" : "Jeda antar-klik (detik)", 0, 60)}
          </div>
        </Card>
        <Card className="space-y-4 !p-5">
          <h2 className="text-lg font-semibold">Slideshow</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {numberField("interval", en ? "Interval (seconds)" : "Interval (detik)", 1, 300)}
            <label className="block min-w-0 text-sm">
              <span className="mb-1.5 block font-medium">{en ? "Rotation mode" : "Mode rotasi"}</span>
              <SingleSelect variant="surface" className="block w-full min-w-0" name="rotation" value={draft.rotation} disabled={busy}
                onValueChange={value => change("rotation", value as AdSettings["rotation"])}>
                <option value="priority">{en ? "Priority order" : "Prioritas urutan"}</option>
                <option value="random">{en ? "Random" : "Acak"}</option>
                <option value="ctr">{en ? "Highest CTR" : "CTR tertinggi"}</option>
              </SingleSelect>
            </label>
            <label className="block min-w-0 text-sm">
              <span className="mb-1.5 block font-medium">{en ? "Transition effect" : "Efek transisi"}</span>
              <SingleSelect variant="surface" className="block w-full min-w-0" name="transition" value={draft.transition} disabled={busy}
                onValueChange={value => change("transition", value as AdSettings["transition"])}>
                <option value="fade">Fade</option>
                <option value="slide">{en ? "Horizontal slide" : "Geser horizontal"}</option>
                <option value="none">{en ? "No effect" : "Tanpa efek"}</option>
              </SingleSelect>
            </label>
          </div>
          <SlotSwitch label={en ? "Pause on hover" : "Jeda saat hover"} name="pauseOnHover" checked={draft.pauseOnHover} disabled={busy}
            onChange={event => change("pauseOnHover", event.currentTarget.checked)} />
        </Card>
      </div>
    </div>
    <div className="contents [&>.ui-bulk]:!bg-card [&_button]:rounded-lg">
      <SaveBar dirty={dirty} saving={busy}
        saveContent={<><Save size={16} aria-hidden="true" />{en ? "Save settings" : "Simpan pengaturan"}</>}>
        <Button className="h-10 rounded-lg" variant="outline" disabled={busy} onClick={() => setDraft(saved)}>
          <RotateCcw size={16} aria-hidden="true" />{en ? "Discard" : "Batalkan"}
        </Button>
      </SaveBar>
    </div>
  </form>;
}
