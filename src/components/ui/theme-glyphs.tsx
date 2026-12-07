import { Icon } from "./icon";

export const themeButtonClass = "inline-flex shrink-0 items-center gap-0.5 rounded-md border border-rule bg-card p-0.5 focus-visible:outline-focus";

export function ThemeGlyphs() {
  return <>
    <span aria-hidden="true" className="rounded-sm bg-[var(--theme-light-bg)] p-1 text-[color:var(--theme-light-ink)]"><Icon name="sun" /></span>
    <span aria-hidden="true" className="rounded-sm bg-[var(--theme-dark-bg)] p-1 text-[color:var(--theme-dark-ink)]"><Icon name="moon" /></span>
  </>;
}
