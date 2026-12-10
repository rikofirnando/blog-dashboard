import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = { title: "Blog Dashboard" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" data-theme="light" suppressHydrationWarning>
      {/* Browser extensions can add attributes to body before React hydrates. */}
      <body suppressHydrationWarning className="bg-paper font-sans text-ink antialiased">
        {children}
        <Script src="/public-theme.js" strategy="beforeInteractive" />
      </body>
    </html>
  );
}
