import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Blog Dashboard" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" data-theme="light" suppressHydrationWarning>
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- Apply the saved theme before painting. */}
        <script src="/public-theme.js" />
      </head>
      {/* Browser extensions can add attributes to body before React hydrates. */}
      <body suppressHydrationWarning className="bg-paper font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
