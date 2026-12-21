"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyText } from "../../../public/public-copy.js";
import { useLab } from "./client";
import { translate } from "./common";

const preference = "practice-testid-inspector";
const formats = ["CSS", "XPath", "Playwright", "Cypress", "Selenium"] as const;

function locator(id: string, format: typeof formats[number]) {
  const quoted = JSON.stringify(id);
  const css = `[data-testid=${quoted}]`;
  switch (format) {
    case "CSS": return css;
    case "XPath": return `//*[@data-testid=${quoted}]`;
    case "Playwright": return `page.getByTestId(${quoted})`;
    case "Cypress": return `cy.get(${JSON.stringify(css)})`;
    case "Selenium": return `driver.findElement(By.cssSelector(${JSON.stringify(css)}))`;
  }
}

export function Inspector() {
  const { locale, t, toast } = useLab();
  const [enabled, setEnabled] = useState(false);
  const [target, setTarget] = useState<{ id: string; rect: DOMRect }>();
  const [selected, setSelected] = useState<string>();
  const [format, setFormat] = useState<typeof formats[number]>("CSS");
  const copy = useCallback(async (id: string) => {
    try { await copyText(locator(id, format)); toast(translate(locale, "Locator disalin.", "Locator copied.")); }
    catch { toast(translate(locale, "Salin locator secara manual.", "Copy the locator manually.")); }
  }, [format, locale, toast]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(preference) === "true";
      if (saved) requestAnimationFrame(() => setEnabled(true));
    } catch {}
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const getElement = (event: Event) => {
      if (!(event.target instanceof Element) || event.target.closest("[data-inspector-control]")) return;
      const element = event.target.closest<HTMLElement>("[data-testid]");
      const id = element?.dataset.testid;
      if (!id || !element || !/^[a-z0-9-]+$/.test(id)) return;
      return { id, element };
    };
    const highlight = (event: Event) => {
      const active = getElement(event);
      setTarget(active ? { id: active.id, rect: active.element.getBoundingClientRect() } : undefined);
    };
    const clear = () => setTarget(undefined);
    const inspect = (event: MouseEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const active = getElement(event);
      if (!active) return;
      event.preventDefault();
      event.stopPropagation();
      setSelected(active.id);
      void copy(active.id);
    };
    document.addEventListener("pointerover", highlight);
    document.addEventListener("focusin", highlight);
    document.addEventListener("click", inspect, true);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    return () => {
      document.removeEventListener("pointerover", highlight);
      document.removeEventListener("focusin", highlight);
      document.removeEventListener("click", inspect, true);
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
    };
  }, [copy, enabled]);
  return <div data-inspector-control className="space-y-2">
    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 font-medium">
      <input type="checkbox" name="inspector" checked={enabled} data-testid="practice-inspector-enabled-checkbox"
        onChange={(event) => {
          const next = event.target.checked;
          setEnabled(next);
          setTarget(undefined);
          setSelected(undefined);
          try { localStorage.setItem(preference, String(next)); } catch {}
        }} />{t("Inspector data-testid", "data-testid Inspector")}
    </label>
    <div className="inspector-help" aria-hidden={!enabled}><p className="text-sm text-muted">{t("Arahkan pointer atau fokuskan elemen, lalu klik untuk menyalin locator. Gunakan Ctrl/Cmd + klik untuk membuka tautan.",
      "Hover over or focus an element, then activate it to copy a locator. Use Ctrl/Cmd + click to open a link.")}</p></div>
    {enabled && target && <div aria-hidden="true" className="pointer-events-none fixed z-[65] border-2 border-accent bg-accent/10"
      style={{ top: target.rect.top, left: target.rect.left, width: target.rect.width, height: target.rect.height }}>
      <span className="absolute left-0 top-0 max-w-[90vw] break-all rounded-sm bg-accent px-1 font-mono text-xs text-[var(--color-on-accent)]">{target.id}</span>
    </div>}
    {enabled && selected && <section aria-label={t("Locator elemen", "Element locator")} data-testid="practice-inspector-locator-panel"
      className="fixed bottom-20 right-4 z-[66] w-[min(26rem,calc(100%-2rem))] space-y-3 rounded-card border border-accent bg-card p-4 shadow-xl">
      <div className="flex items-start justify-between gap-2"><code className="break-all" translate="no">{selected}</code>
        <Button variant="ghost" data-testid="practice-inspector-close-button" onClick={() => setSelected(undefined)}>{t("Tutup", "Close")}</Button>
      </div>
      <label className="flex items-center gap-2">{t("Format", "Format")}
        <select name="locator-format" value={format} data-testid="practice-inspector-format-select" className="rounded-md border border-rule bg-card p-2"
          onChange={(event) => setFormat(event.target.value as typeof format)}>
          {formats.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <code dir="ltr" translate="no" className="block break-all rounded-md bg-paper p-2 text-sm" data-testid="practice-inspector-locator-value">{locator(selected, format)}</code>
      <Button data-testid="practice-inspector-copy-button" onClick={() => void copy(selected)}>{t("Salin locator", "Copy locator")}</Button>
    </section>}
  </div>;
}
