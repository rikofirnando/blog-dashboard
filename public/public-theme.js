(() => {
  const root = document.documentElement;
  const key = "theme";
  const applyStored = () => {
    try { root.dataset.theme = localStorage.getItem(key) === "dark" ? "dark" : "light"; } catch {}
  };
  applyStored();
  addEventListener("storage", (event) => { if (event.key === key || event.key === null) applyStored(); });
  addEventListener("pageshow", applyStored);
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector("[data-blog-theme]");
    if (!button) return;
    const reflect = () => button.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
    reflect();
    new MutationObserver(reflect).observe(root, { attributeFilter: ["data-theme"] });
    button.addEventListener("click", () => {
      const theme = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = theme;
      try { localStorage.setItem(key, theme); } catch {}
    });
  }, { once: true });
})();
