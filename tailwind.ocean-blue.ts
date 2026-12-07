import type { Config } from "tailwindcss";

// Palette, typography and card radius from the portfolio's assets/css/styles.css.
export default {
  theme: {
    extend: {
      colors: {
        paper: "var(--color-paper)",
        card: "var(--color-card)",
        ink: "var(--color-ink)",
        muted: "var(--color-muted)",
        rule: "var(--color-rule)",
        accent: "var(--color-accent)",
        focus: "var(--color-focus)",
      },
      fontFamily: {
        sans: ["Inter", "Arial", "sans-serif"],
        display: ["Plus Jakarta Sans", "Arial", "sans-serif"],
      },
      borderRadius: { card: "16px" },
    },
  },
} satisfies Partial<Config>;
