import { LoaderCircle, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboardEnglish } from "../language";

export function ReplyButtons({ busy, empty, cancel }: { busy: boolean; empty: boolean; cancel: () => void }) {
  const en = useDashboardEnglish();
  const SendIcon = busy ? LoaderCircle : Send;
  return <div className="flex flex-wrap items-center justify-end gap-2">
    <Button variant="outline" className="h-9 min-h-9 rounded-lg px-3.5" disabled={busy} onClick={cancel}>
      <X size={16} aria-hidden />{en ? "Cancel" : "Batal"}
    </Button>
    <Button type="submit" className="h-9 min-h-9 rounded-lg px-4" disabled={busy || empty} aria-busy={busy}>
      <SendIcon size={16} aria-hidden className={busy ? "motion-safe:animate-spin" : undefined} />
      {en ? "Send reply" : "Kirim balasan"}
    </Button>
  </div>;
}
