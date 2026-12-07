"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { ThemeGlyphs, themeButtonClass } from "@/components/ui/theme-glyphs";

const storageKey = "theme";

export function ThemeToggle({ locale = "id", compact = false, className }: { locale?: "id" | "en"; compact?: boolean; className?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const label = locale === "en" ? "Toggle theme" : "Ganti tema";

  useEffect(() => {
    try {
      const theme = localStorage.getItem(storageKey);
      if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
    } catch {}
    const preference = matchMedia("(prefers-color-scheme: dark)");
    const reflect = () => button.current?.setAttribute("aria-pressed", String(getComputedStyle(document.documentElement).colorScheme === "dark"));
    reflect();
    preference.addEventListener("change", reflect);
    return () => preference.removeEventListener("change", reflect);
  }, []);

  function toggle() {
    const dark = getComputedStyle(document.documentElement).colorScheme !== "dark";
    const theme = dark ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    button.current?.setAttribute("aria-pressed", String(dark));
    try { localStorage.setItem(storageKey, theme); } catch {}
  }

  return <button ref={button} type="button" aria-label={label} aria-pressed={false} title={label}
    onClick={toggle} className={className ?? themeButtonClass}>{compact ? <>
      <span className="group-aria-pressed:hidden"><Icon name="moon" /></span>
      <span className="hidden group-aria-pressed:inline-flex"><Icon name="sun" /></span>
    </> : <ThemeGlyphs />}</button>;
}
