import type { Metadata } from "next";
import { ThemeToggle } from "../(public)/theme-toggle";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-paper px-4 py-10 sm:py-16">
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      {children}
    </div>
  </main>;
}
