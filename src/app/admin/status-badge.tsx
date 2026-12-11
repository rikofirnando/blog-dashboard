type Tone = "green" | "amber" | "red" | "gray";
const colors: Record<Tone, string> = {
  green: "border-emerald-500/40 bg-emerald-500/10 text-[var(--color-success)]",
  amber: "border-amber-500/40 bg-amber-500/10 text-[var(--color-warning)]",
  red: "border-red-500/40 bg-red-500/10 text-[var(--color-danger)]",
  gray: "border-rule bg-paper text-muted",
};

export function StatusBadge({ tone, children, testId }: { tone: Tone; children: React.ReactNode; testId?: string }) {
  return <span data-testid={testId} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${colors[tone]}`}><span aria-hidden="true" className="size-1.5 rounded-full bg-current" />{children}</span>;
}
