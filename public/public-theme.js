(() => {
  const root = document.documentElement;
  const key = "theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const applyStored = () => {
    let choice;
    try { choice = localStorage.getItem(key); } catch {}
    root.dataset.theme = choice === "dark" || choice === "light" ? choice : system.matches ? "dark" : "light";
  };
  applyStored();
  if (/^\/admin(?:\/|$)/.test(location.pathname) || location.pathname === "/dashboard/notifikasi") {
    let sidebar;
    try { sidebar = localStorage.getItem("riko-dashboard-sidebar"); } catch {}
    if (sidebar === "compact" || (!sidebar && matchMedia("(max-width: 1279px)").matches)) {
      root.setAttribute("data-initial-compact", "");
    }
  }
  system.addEventListener("change", applyStored);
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
