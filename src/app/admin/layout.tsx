import type { Metadata } from "next";
import localFont from "next/font/local";
import "./foundation.css";
import { AdminWorkspace } from "./workspace";

const sans = localFont({
  src: "../../../public/fonts/plus-jakarta-sans.woff2",
  weight: "400 800", display: "swap", variable: "--dashboard-font-sans",
});

const mono = localFont({
  src: "../../../public/fonts/jetbrains-mono.woff2",
  weight: "400 800", display: "swap", preload: false, variable: "--dashboard-font-mono",
});

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <main data-ui="dashboard" suppressHydrationWarning className={`admin-shell w-full min-h-screen ${sans.variable} ${mono.variable}`}>
    <style>{`:root:has([data-ui="dashboard"]) { --ui-font-sans: ${sans.style.fontFamily}; --ui-font-mono: ${mono.style.fontFamily}; }`}</style>
    <AdminWorkspace>{children}</AdminWorkspace>
  </main>;
}
