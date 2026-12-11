import { fingerprint } from "./public-visitor.js";

const panel = document.querySelector("[data-article-reactions]");
if (panel) {
  const buttons = [...panel.querySelectorAll("[data-reaction]")];
  const status = panel.querySelector("[role=status]");
  const en = panel.closest("[lang]")?.lang === "en";
  const numbers = new Intl.NumberFormat(en ? "en-GB" : "id-ID");
  let selected = null;

  async function update(action, reaction) {
    buttons.forEach((button) => { button.disabled = true; });
    status.textContent = "";
    try {
      const response = await fetch("/api/public/engagement", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, post: panel.dataset.articleReactions, fingerprint: await fingerprint(), reaction }),
      });
      if (!response.ok) throw new Error();
      const state = await response.json();
      selected = state.selected;
      for (const button of buttons) {
        button.setAttribute("aria-pressed", String(button.dataset.reaction === selected));
        const count = button.querySelector("[data-count]");
        count.textContent = numbers.format(state.counts[button.dataset.reaction] ?? 0);
        count.hidden = false;
      }
    } catch {
      status.textContent = en ? "Reactions are unavailable." : "Reaksi belum dapat dimuat.";
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  for (const button of buttons) button.addEventListener("click", () => {
    if (!reduced.matches) button.firstElementChild.animate([{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 220 });
    void update("react", selected === button.dataset.reaction ? null : button.dataset.reaction);
  });
  addEventListener("pageshow", (event) => { if (event.persisted) void update("view"); });
  void update("view");
}
