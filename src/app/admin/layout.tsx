import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-screen-2xl space-y-6 px-4 py-10 sm:px-8">{children}</main>;
}
