import type { Metadata } from "next";
import { ThemeToggle } from "../(public)/theme-toggle";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-paper px-4 py-10 sm:py-16 has-[[data-dashboard-login]]:grid has-[[data-dashboard-login]]:items-center has-[[data-dashboard-login]]:bg-ui-bg has-[[data-dashboard-login]]:py-4">
    <div className="group mx-auto w-full max-w-xl space-y-5 has-[[data-dashboard-login]]:max-w-[420px] has-[[data-dashboard-login]]:space-y-0">
      <div className="flex justify-end group-has-[[data-dashboard-login]]:hidden">
        <ThemeToggle />
      </div>
      {children}
    </div>
  </main>;
}
