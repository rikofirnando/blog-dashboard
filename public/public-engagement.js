import { fingerprint } from "./public-visitor.js";

const panel = document.querySelector("[data-article-reactions]");
if (panel) {
  const buttons = [...panel.querySelectorAll("[data-reaction]")];
  const status = panel.querySelector("[role=status]");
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
        button.querySelector("[data-count]").textContent = state.counts[button.dataset.reaction] ?? 0;
      }
    } catch {
      status.textContent = panel.closest("[lang]")?.lang === "en" ? "Reactions are unavailable." : "Reaksi belum dapat dimuat.";
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  for (const button of buttons) button.addEventListener("click", () =>
    update("react", selected === button.dataset.reaction ? null : button.dataset.reaction));
  addEventListener("pageshow", (event) => { if (event.persisted) void update("view"); });
  void update("view");
}
