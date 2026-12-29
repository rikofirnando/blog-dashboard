"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/surface";
import { useDashboardEnglish } from "./language";

type PageKind = "dashboard" | "stats";

export function OverviewText({ id, en }: { id: string; en: string }) {
  return useDashboardEnglish() ? en : id;
}

export function OverviewError({ page }: { page: PageKind }) {
  const english = useDashboardEnglish();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const title = page === "stats" ? (english ? "Statistics" : "Statistik") : "Dashboard";

  return <Card className="space-y-3" data-testid={`${page}-data-error`}>
    <p role="alert" className="flex items-center gap-2 font-semibold text-[var(--ui-danger)]">
      <Icon name="info" />{english ? `Could not load ${title.toLowerCase()}.` : `Gagal memuat ${title.toLowerCase()}.`}
    </p>
    <Button variant="outline" className="min-h-11" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      {pending ? (english ? "Loading…" : "Memuat…") : (english ? "Try again" : "Coba lagi")}
    </Button>
  </Card>;
}
