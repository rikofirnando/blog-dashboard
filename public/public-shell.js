(() => {
  const header = document.querySelector("[data-public-header]");
  if (!header) return;
  const topButton = document.querySelector("[data-scroll-top]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const shell = header.closest(".public-shell");
  const syncHeader = () => shell.style.setProperty("--public-header-height", Math.ceil(header.getBoundingClientRect().height) + "px");
  new ResizeObserver(syncHeader).observe(header);
  syncHeader();

  const visibility = () => topButton?.classList.toggle("is-visible", scrollY > 320);
  addEventListener("scroll", visibility, { passive: true });
  addEventListener("pageshow", visibility);
  visibility();
  topButton?.addEventListener("click", () => {
    header.querySelector("a")?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
  });

  for (const form of shell.querySelectorAll("[data-public-search]")) {
    const input = form.querySelector("input[type=search]");
    const clear = form.querySelector("[data-search-clear]");
    const reflect = () => { clear.hidden = !input.value; };
    input.addEventListener("input", reflect);
    addEventListener("pageshow", reflect);
    clear.addEventListener("click", () => {
      input.value = "";
      input.focus();
      reflect();
    });
    reflect();
  }

  for (const sort of shell.querySelectorAll("[data-public-sort]")) {
    sort.addEventListener("change", () => sort.form.requestSubmit());
  }

  const drawer = header.querySelector("[data-mobile-menu]");
  const nav = header.querySelector(".public-main-nav");
  const menus = [...header.querySelectorAll("[data-public-disclosure]"), drawer].filter(Boolean);
  for (const menu of menus) {
    const summary = menu.querySelector("summary");
    const contains = (target) => menu.contains(target) || (menu === drawer && nav.contains(target));
    document.addEventListener("click", ({ target }) => {
      if (menu.open && !contains(target)) menu.open = false;
    });
    header.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !menu.open || !contains(event.target)) return;
      if (menu === drawer && event.defaultPrevented) return;
      event.preventDefault();
      menu.open = false;
      summary.focus();
    });
  }
})();
