(() => {
  const key = "theme";
  const root = document.documentElement;
  const button = document.querySelector("[data-blog-theme]");
  try {
    const stored = localStorage.getItem(key);
    if (stored === "dark" || stored === "light") root.dataset.theme = stored;
  } catch {}
  const reflect = () => button?.setAttribute("aria-pressed", String(getComputedStyle(root).colorScheme === "dark"));
  reflect();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", reflect);
  button?.addEventListener("click", () => {
    const theme = getComputedStyle(root).colorScheme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    reflect();
    try { localStorage.setItem(key, theme); } catch {}
  });
})();
