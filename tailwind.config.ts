import type { Config } from "tailwindcss";
import oceanBlue from "./tailwind.ocean-blue";

export default {
  content: ["./src/**/*.{ts,tsx}", "./public/*.js"],
  theme: { extend: {
    colors: Object.fromEntries(
      ("bg surface surface-2 border text muted primary primary-hover on-primary ring success success-bg warning warning-bg danger danger-bg info info-bg link border-input on-danger neutral neutral-bg nav-bg nav-on nav-hover nav-text nav-active nav-label nav-ring").split(" ").map(key => [`ui-${key}`, `var(--ui-${key})`]),
    ),
    fontFamily: { ui: ["var(--ui-font-sans)"], article: ["var(--ui-font-article)"], code: ["var(--ui-font-mono)"] },
    borderRadius: { control: "var(--ui-radius-control)", panel: "var(--ui-radius-panel)", modal: "var(--ui-radius-modal)" },
    boxShadow: { pop: "var(--ui-shadow-pop)", modal: "var(--ui-shadow-modal)" },
  } },
  presets: [oceanBlue],
} satisfies Config;
