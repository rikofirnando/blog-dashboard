(() => {
  const article = document.querySelector("[data-article-presentation]");
  if (!article) return;
  const body = article.querySelector("[data-article-body]") ?? article;
  const header = document.querySelector("[data-public-header]");
  const en = article.lang === "en";
  const bar = document.querySelector("[data-reading-bar]");
  const meter = document.querySelector("[data-toc-progress]");
  const percent = document.querySelector("[data-toc-percent]");
  const toc = document.querySelector("[data-toc-scroll]");
  const index = [...(toc?.querySelectorAll("a") ?? [])].map((link) => [
    document.getElementById(decodeURIComponent(link.hash.slice(1))), link,
  ]).filter(([heading]) => heading);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let activeLink;
  let frame = 0;

  function centerActiveLink() {
    if (!toc?.clientHeight || !activeLink) return;
    const box = toc.getBoundingClientRect();
    const link = activeLink.getBoundingClientRect();
    toc.scrollTo({ top: toc.scrollTop + link.top - box.top + (link.height - toc.clientHeight) / 2, behavior: "instant" });
  }

  function update() {
    frame = 0;
    const { top, height } = body.getBoundingClientRect();
    const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
    const travel = height - (innerHeight - headerBottom);
    const progress = travel > 0 ? Math.min(1, Math.max(0, (headerBottom - top) / travel)) : Number(top + height <= innerHeight);
    const value = Math.round(progress * 100);
    if (meter && meter.value !== value) { meter.value = value; percent.textContent = value + "%"; }
    if (bar) bar.style.transform = `scaleX(${progress})`;
    const atBottom = scrollY > 0 && Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
    const current = index.findLast(([heading]) => {
      const rect = heading.getBoundingClientRect();
      return atBottom ? rect.top < innerHeight : rect.top <= (parseFloat(getComputedStyle(heading).scrollMarginTop) || 0) + 2;
    }) ?? index[0];
    const next = current?.[1];
    if (next === activeLink) return;
    activeLink?.removeAttribute("aria-current");
    activeLink = next;
    activeLink?.setAttribute("aria-current", "location");
    centerActiveLink();
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", () => { schedule(); centerActiveLink(); }, { passive: true });
  toc?.closest("details")?.addEventListener("toggle", () => centerActiveLink());
  new ResizeObserver(schedule).observe(body);
  for (const [heading, link] of index) {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
    });
  }
  update();

  function button(label, handler) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.className = "article-control";
    control.addEventListener("click", handler);
    return control;
  }
  for (const player of article.querySelectorAll("iframe[data-player]")) {
    const control = button(en ? "Play video" : "Putar video", () => {
      player.src = player.dataset.player;
      player.hidden = false;
      control.remove();
      player.focus();
    });
    player.before(control);
  }
  const dialog = document.createElement("dialog");
  dialog.className = "article-lightbox";
  const large = document.createElement("img");
  dialog.setAttribute("aria-label", en ? "Image preview" : "Pratinjau gambar");
  dialog.append(button(en ? "Close" : "Tutup", () => dialog.close()), large);
  article.append(dialog);
  for (const image of article.querySelectorAll("img")) {
    if (image === large || image.getAttribute("role") === "presentation" || !image.alt) continue;
    const control = button(en ? "Enlarge image" : "Perbesar gambar", () => {
      large.src = image.src;
      large.alt = image.alt;
      dialog.showModal();
    });
    image.after(control);
  }
})();
