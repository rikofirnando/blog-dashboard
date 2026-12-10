"use client";

import { useEffect, useRef } from "react";
import { ThemeGlyphs, themeButtonClass } from "@/components/ui/theme-glyphs";

const storageKey = "theme";

export function ThemeToggle({ locale = "id", className }: { locale?: "id" | "en"; className?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const label = locale === "en" ? "Toggle theme" : "Ganti tema";

  useEffect(() => {
    const root = document.documentElement;
    const reflect = () => button.current?.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
    reflect();
    const observer = new MutationObserver(reflect);
    observer.observe(root, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const dark = document.documentElement.dataset.theme !== "dark";
    const theme = dark ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    button.current?.setAttribute("aria-pressed", String(dark));
    try { localStorage.setItem(storageKey, theme); } catch {}
  }

  return <button ref={button} type="button" aria-label={label} aria-pressed={false} title={label}
    onClick={toggle} className={className ?? themeButtonClass}><ThemeGlyphs /></button>;
}
