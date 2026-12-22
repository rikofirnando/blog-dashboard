"use client";

import { useSyncExternalStore } from "react";

export const localeKey = "riko-dashboard-language";
export const localeEvent = "riko-dashboard-language-change";
function subscribe(onChange: () => void) {
  window.addEventListener(localeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(localeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getEnglish() {
  try { return localStorage.getItem(localeKey) === "en"; } catch { return false; }
}

export function useDashboardEnglish() { return useSyncExternalStore(subscribe, getEnglish, () => false); }

