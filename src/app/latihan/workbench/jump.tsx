import { useEffect, useState } from "react";
import { useConsoleText } from "./text";

const jumps = [
  ["flow", "Alur 01–04|Steps 01–04"],
  ["basics", "Belajar Dasar API|API basics"],
  ["methods", "Method & Perbandingan|Compare methods"],
  ["scripts", "Anatomi & Snippet|Anatomy & snippets"],
  ["api-workbench", "API Workbench"],
  ["negative", "Bank Skenario Negatif|Negative scenarios"],
];
export function Jump() {
  const loc = useConsoleText();
  const [active, set] = useState("flow");
  useEffect(() => {
    const sections = jumps.map(([id]) => document.getElementById(id));
    const track = () => set(sections.filter((el) => el && el.getBoundingClientRect().top <= 190).at(-1)?.id ?? "flow");
    track();
    window.addEventListener("scroll", track, { passive: true });
    return () => window.removeEventListener("scroll", track);
  }, []);
  useEffect(() => {
    const pill = document.querySelector<HTMLElement>('[data-testid="api-jump-' + active + '"]');
    const bar = pill?.parentElement;
    if (bar && pill) bar.scrollLeft = pill.offsetLeft - (bar.clientWidth - pill.offsetWidth) / 2;
  }, [active]);
  return (
    <nav aria-label={loc("Materi API|API lessons")} className="api-jumps">
      {jumps.map(([id, label]) => (
        <a key={id} className="chip" aria-current={active === id} href={"#" + id} data-testid={"api-jump-" + id}>
          {loc(label)}
        </a>
      ))}
    </nav>
  );
}
