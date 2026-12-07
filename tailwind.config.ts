import type { Config } from "tailwindcss";
import oceanBlue from "./tailwind.ocean-blue";

export default {
  content: ["./src/**/*.{ts,tsx}", "./public/*.js"],
  presets: [oceanBlue],
} satisfies Config;
