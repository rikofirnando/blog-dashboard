import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Blog Dashboard" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      {/* Browser extensions can add attributes to body before React hydrates. */}
      <body suppressHydrationWarning className="bg-paper font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
