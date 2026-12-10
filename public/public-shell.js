(() => {
  const header = document.querySelector("[data-public-header]");
  const topButton = document.querySelector("[data-scroll-top]");
  const search = document.querySelector("[data-public-search]");
  if (!header || !topButton) return;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const shell = header.parentElement;
  const syncHeader = () => shell.style.setProperty("--public-header-height", Math.ceil(header.getBoundingClientRect().height) + "px");
  new ResizeObserver(syncHeader).observe(header);
  syncHeader();

  const visibility = () => topButton.classList.toggle("is-visible", scrollY > 320);
  addEventListener("scroll", visibility, { passive: true });
  addEventListener("pageshow", visibility);
  visibility();
  topButton.addEventListener("click", () => {
    header.querySelector("a")?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
  });
  if (!search) return;
  const input = search.querySelector("input[type=search]");
  search.addEventListener("reset", () => input.focus());
})();
