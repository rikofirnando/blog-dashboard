import { copyText, publicToast } from "./public-copy.js";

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
    updateCurrent();
  }

  function updateCurrent() {
    const atBottom = scrollY > 0 && Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
    let lo = 0;
    let hi = index.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const heading = index[mid][0];
      const limit = atBottom ? innerHeight : (parseFloat(getComputedStyle(heading).scrollMarginTop) || 0) + 2;
      if (heading.getBoundingClientRect().top <= limit) lo = mid + 1;
      else hi = mid;
    }
    const next = index[Math.max(0, lo - 1)]?.[1];
    if (next === activeLink) return;
    activeLink?.removeAttribute("aria-current");
    activeLink = next;
    activeLink?.setAttribute("aria-current", "location");
    centerActiveLink();
  }
  let intersection;
  function watchHeadings() {
    intersection?.disconnect();
    if (!index.length || !("IntersectionObserver" in window)) return;
    const offset = Math.min(innerHeight - 2, Math.max(0, Math.round((header?.getBoundingClientRect().height ?? 0) + 14)));
    intersection = new IntersectionObserver(updateCurrent, { rootMargin: `-${offset}px 0px -${innerHeight - offset - 2}px 0px` });
    for (const [heading] of index) intersection.observe(heading);
    updateCurrent();
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  addEventListener("scroll", schedule, { passive: true });
  const wide = matchMedia("(min-width: 1024px)");
  const details = toc?.closest("details");
  const syncToc = () => { if (details) details.open = wide.matches; };
  wide.addEventListener("change", syncToc);
  syncToc();
  addEventListener("resize", () => { schedule(); watchHeadings(); centerActiveLink(); }, { passive: true });
  if (header) new ResizeObserver(watchHeadings).observe(header);
  watchHeadings();
  toc?.closest("details")?.addEventListener("toggle", () => centerActiveLink());
  new ResizeObserver(schedule).observe(body);
  for (const [heading, link] of index) {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      if (details && !wide.matches) details.open = false;
      heading.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
      updateCurrent();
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
  for (const heading of body.querySelectorAll("h2[id], h3[id]")) {
    const label = en ? "Copy link to " : "Salin tautan ke ";
    const anchor = button(label + heading.textContent.trim(), async () => {
      const address = new URL(location.href);
      address.hash = encodeURIComponent(heading.id);
      try {
        await copyText(address.href);
        publicToast(en ? "Link copied" : "Tautan disalin");
      } catch {
        history.replaceState(null, "", address.hash);
        publicToast(en ? "Copy the link from the address bar" : "Salin tautan dari bilah alamat");
      }
    });
    anchor.setAttribute("aria-label", anchor.textContent);
    anchor.title = anchor.textContent;
    anchor.textContent = "#";
    anchor.className = "article-heading-copy";
    heading.append(anchor);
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
