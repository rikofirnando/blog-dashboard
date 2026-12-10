import { Icon } from "./icon";

export const themeButtonClass = "inline-grid size-9 shrink-0 place-items-center rounded-lg border border-rule bg-card text-accent hover:bg-[var(--color-hover)] focus-visible:outline-focus";

export function ThemeGlyphs() {
  return <>
    <span aria-hidden="true" className="theme-moon"><Icon name="moon" /></span>
    <span aria-hidden="true" className="theme-sun"><Icon name="sun" /></span>
  </>;
}
