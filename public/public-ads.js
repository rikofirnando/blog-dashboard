(() => {
  const article = document.querySelector("[data-article-presentation]");
  const body = article?.querySelector("[data-article-body]") ?? document.querySelector("[data-public-ad-body]");
  const layout = document.querySelector("[data-article-ad-layout]");
  if (!body || !layout) return;
  const en = (article?.lang ?? document.documentElement.lang) === "en";
  const page = document.currentScript?.dataset.adPage ?? (article ? "article" : "other");
  const category = layout.dataset.adCategory;
  const desktop = matchMedia("(min-width: 1024px)");
  const tablet = matchMedia("(min-width: 768px)");
  const seen = new Set();
  const closed = new Map();
  const context = () => ({ page, ...(category ? { category } : {}), device: desktop.matches ? "desktop" : tablet.matches ? "tablet" : "mobile" });

  function track(banner, event, audience) {
    void fetch("/api/public/ads", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ ...audience, id: banner.id, event }),
    }).catch(() => {});
  }
  const text = en ? { ad: "Advertisement", previous: "Previous ad", next: "Next ad", close: "Close ad" }
    : { ad: "Iklan", previous: "Iklan sebelumnya", next: "Iklan berikutnya", close: "Tutup iklan" };

  function node(tag, className, label = "") {
    const result = document.createElement(tag);
    if (className) result.className = className;
    result.textContent = label;
    return result;
  }

  function button(label, glyph, click) {
    const result = node("button", "min-h-8 min-w-8 rounded-md border border-rule bg-card px-2 text-accent hover:bg-[var(--color-hover)] focus-visible:outline-focus", glyph);
    result.type = "button";
    result.setAttribute("aria-label", label);
    result.title = label;
    result.addEventListener("click", click);
    return result;
  }

  function mount(position, banners, settings, elapsed, audience) {
    const right = position === "right";
    let current = 0;
    let pointer;
    let lastTurn = performance.now();
    let lastClose = -Infinity;
    let suppressClick = false;
    const clicks = (id) => closed.get(id) ?? 0;

    const frame = node(right ? "aside" : "section", right ? "article-ad" : "article-ad my-4 min-w-0 rounded-card border border-rule bg-card p-2");
    frame.dataset.adPosition = position;
    frame.setAttribute("aria-label", text.ad);
    const header = node("div", right ? "ad-close-controls z-10 flex items-center gap-1" : "mb-2 flex items-center justify-between gap-2");
    const progress = node("span", "rounded-md bg-card px-1.5 py-1 text-xs tabular-nums text-muted");
    progress.setAttribute("aria-hidden", "true");
    const close = button(text.close, "×", () => {
      const banner = active[current];
      const now = performance.now();
      if (!banner || now - lastClose < 1000) return;
      lastClose = now;
      closed.set(banner.id, clicks(banner.id) + 1);
      update();
    });
    const viewport = node("div", right ? "article-ad-image overflow-hidden" : "article-ad-image overflow-hidden rounded-lg bg-paper");
    const footer = node("div", right ? "ad-slide-controls" : "mt-2 flex items-center justify-center gap-2");
    const indicator = node("span", right ? "ad-slide-index rounded-md bg-card px-2 py-1 text-xs tabular-nums text-muted" : "min-w-12 text-center text-xs tabular-nums text-muted");
    footer.append(button(text.previous, "‹", () => move(-1)), indicator, button(text.next, "›", () => move(1)));
    header.append(right ? progress : node("span", "px-1 text-xs font-medium text-muted", text.ad), close);
    const sponsor = node("span", "mb-1 w-fit rounded-full border border-rule bg-card px-2 py-0.5 text-xs font-semibold text-muted", "Sponsor");
    sponsor.hidden = true;
    frame.append(sponsor, viewport, footer, header);
    if (!right) frame.prepend(header);
    let active = [];
    let displayed;
    let interval;
    let visibility;
    function destroy() {
      clearInterval(interval);
      visibility?.disconnect();
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      frame.remove();
      if (right) layout.removeAttribute("data-ads-right");
    }

    function move(delta) {
      if (active.length < 2) return;
      current = (current + delta + active.length) % active.length;
      lastTurn = performance.now();
      update();
    }

    function update() {
      const existing = active[current];
      active = banners.filter((item) => clicks(item.id) < settings.closeClicks && Date.parse(item.expiresAt) > elapsed());
      if (!active.length) {
        destroy();
        return;
      }
      current = Math.max(0, active.indexOf(existing));
      const banner = active[current];
      const step = clicks(banner.id) + "/" + settings.closeClicks;
      progress.textContent = step;
      const closeLabel = text.close + " (" + step + ")";
      close.setAttribute("aria-label", closeLabel);
      close.title = closeLabel;
      footer.hidden = active.length < 2;
      indicator.textContent = (current + 1) + " / " + active.length;
      if (displayed === banner.id) return;
      displayed = banner.id;
      sponsor.hidden = !banner.sponsor;
      visibility?.disconnect();
      if (position === "right") viewport.style.aspectRatio = banner.width + " / " + banner.height;
      const img = node("img", "mx-auto block h-full w-full object-contain");
      Object.assign(img, { src: banner.image, alt: banner.name, width: banner.width, height: banner.height, draggable: false });
      if (banner.url) {
        const anchor = node("a", "block h-full");
        Object.assign(anchor, { href: banner.url, target: "_blank", rel: "sponsored noopener noreferrer", draggable: false });
        const countClick = (event) => {
          if (!event.defaultPrevented && (event.type === "click" || event.button === 1)) track(banner, "click", audience);
        };
        anchor.addEventListener("click", countClick);
        anchor.addEventListener("auxclick", countClick);
        anchor.append(img);
        viewport.replaceChildren(anchor);
      } else viewport.replaceChildren(img);
      if (!seen.has(banner.id)) {
        let inView = false;
        function markView() {
          if (!inView || document.hidden || !img.complete || !img.naturalWidth || !img.isConnected || seen.has(banner.id)) return;
          seen.add(banner.id);
          visibility.disconnect();
          track(banner, "view", audience);
        }
        visibility = new IntersectionObserver(([entry]) => { inView = entry.intersectionRatio >= 0.5; markView(); }, { threshold: 0.5 });
        img.addEventListener("load", markView, { once: true });
        visibility.observe(img);
      }
    }

    viewport.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    function release(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      const delta = event.clientX - pointer.x;
      const vertical = event.clientY - pointer.y;
      pointer = undefined;
      if (event.type === "pointercancel" || Math.abs(delta) < 30 || Math.abs(delta) <= Math.abs(vertical)) return;
      suppressClick = true;
      move(delta < 0 ? 1 : -1);
    }
    frame.addEventListener("click", (event) => {
      if (suppressClick && viewport.contains(event.target)) { event.preventDefault(); suppressClick = false; }
    }, true);
    update();
    if (!active.length) return destroy;
    if (position === "right") {
      layout.setAttribute("data-ads-right", "");
      layout.append(frame);
    } else if (position === "top") {
      if (article) body.before(frame);
      else body.prepend(frame);
    } else if (position === "bottom") {
      if (article) body.after(frame);
      else body.append(frame);
    } else {
      const paragraphs = [...body.children].filter((child) => child.tagName === "P");
      const blocks = paragraphs.length ? paragraphs : [...body.children];
      const middle = blocks[Math.max(0, Math.ceil(blocks.length / 2) - 1)];
      if (middle) middle.after(frame);
      else body.append(frame);
    }

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    interval = setInterval(() => {
      update();
      if (!frame.isConnected) return;
      if (!document.hidden && !reduced.matches && !pointer && !frame.matches(":hover, :focus-within") &&
        performance.now() - lastTurn >= settings.interval * 1000) move(1);
    }, 250);
    return destroy;
  }

  let mounted = [];
  let generation = 0;
  let nextStart;
  function loadAds() {
    const current = ++generation;
    const audience = context();
    clearTimeout(nextStart);
    fetch("/api/public/ads?" + new URLSearchParams(audience), { cache: "no-store" }).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then((settings) => {
      if (current !== generation) return;
      const loaded = performance.now();
      mounted.forEach((destroy) => destroy());
      mounted = [];
      const elapsed = () => settings.now + performance.now() - loaded;
      if (settings.nextStart) nextStart = setTimeout(loadAds, Math.min(2_147_483_647, Math.max(1, settings.nextStart - elapsed())));
      for (const position of ["top", "middle", "bottom", "right"]) {
        const banners = settings.banners.filter((banner) => banner.position === position);
        if (banners.length) mounted.push(mount(position, banners, settings, elapsed, audience));
      }
    }).catch(() => {});
  }
  loadAds();
  desktop.addEventListener("change", loadAds);
  tablet.addEventListener("change", loadAds);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadAds(); });
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    mounted.forEach((destroy) => destroy());
    mounted = [];
    loadAds();
  });
})();
