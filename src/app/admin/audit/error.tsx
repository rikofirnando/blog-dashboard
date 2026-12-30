"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboardEnglish } from "../language";
import { DashboardPageHeading } from "../header";

export default function AuditError({ retry }: { retry: () => void }) {
  const english = useDashboardEnglish();
  return <><DashboardPageHeading title="Audit log" />
    <div className="grid justify-items-center gap-3 rounded-panel border border-rule bg-card p-8 text-center">
      <TriangleAlert aria-hidden className="size-6 text-[var(--ui-danger)]" />
      <p role="alert" className="text-sm">{english ? "Could not load audit records." : "Catatan audit gagal dimuat."}</p>
      <Button variant="outline" className="h-10 rounded-lg" onClick={retry}>
        <RefreshCw aria-hidden className="size-4" />{english ? "Try again" : "Coba lagi"}
      </Button>
    </div>
  </>;
}
