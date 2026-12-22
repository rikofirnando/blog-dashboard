import { CircleCheck, Clock, CalendarClock, FileText, CircleX } from "lucide-react";

const tones = {
  green: { Icon: CircleCheck, colors: "bg-[var(--color-success-bg)] text-[var(--color-success)]" },
  amber: { Icon: Clock, colors: "bg-[var(--color-warning-bg)] text-[var(--color-warning)]" },
  red: { Icon: CircleX, colors: "bg-[var(--color-danger-bg)] text-[var(--color-danger)]" },
  blue: { Icon: CalendarClock, colors: "bg-[var(--color-info-bg)] text-[var(--color-info)]" },
  gray: { Icon: FileText, colors: "bg-[var(--color-surface-muted)] text-ui-neutral" },
};

export function StatusBadge({ tone, children, testId }: { tone: keyof typeof tones; children: React.ReactNode; testId?: string }) {
  const { Icon, colors } = tones[tone];
  return <span data-testid={testId} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${colors}`}>
    <Icon aria-hidden size={12} />{children}
  </span>;
}
