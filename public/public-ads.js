(() => {
  const article = document.querySelector("[data-article-presentation]");
  const body = article?.querySelector("[data-article-body]") ?? document.querySelector("[data-public-ad-body]");
  const layout = document.querySelector("[data-article-ad-layout]");
  if (!body || !layout) return;
  const en = (article?.lang ?? document.documentElement.lang) === "en";
  const page = document.currentScript?.dataset.adPage ?? (article ? "article" : "other");
  const category = layout.dataset.adCategory;
  const desktop = matchMedia("(min-width: 1024px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const seen = new Set();
  const closed = new Map();
  const unavailable = new Set();
  const context = () => ({ page, ...(category ? { category } : {}), device: "desktop" });

  function track(banner, event, audience, update) {
    void fetch("/api/public/ads", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ ...audience, id: banner.id, event }),
    }).then((response) => {
      if (response.headers.get("X-Ad-Unavailable") === "1") {
        unavailable.add(banner.id);
        update();
      }
    }).catch(() => {});
  }

  function sessionViews(id, increment = false) {
    try {
      const key = "blog-ad-views:" + id;
      const count = Number(sessionStorage.getItem(key)) || 0;
      if (increment) sessionStorage.setItem(key, String(count + 1));
      return count;
    } catch { return 0; }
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

    const frame = node(right ? "aside" : "section", "article-ad min-w-0");
    frame.dataset.adPosition = position;
    frame.setAttribute("aria-label", text.ad);
    const header = node("div", "ad-close-controls");
    const close = button(text.close, "×", () => {
      const banner = active[current];
      const now = performance.now();
      if (!banner || now - lastClose < settings.closeDelay * 1000) return;
      lastClose = now;
      closed.set(banner.id, clicks(banner.id) + 1);
      update(true);
    });
    close.className = "ad-close-button";
    close.removeAttribute("title");
    const viewport = node("div", "article-ad-image overflow-hidden");
    const footer = node("div", "ad-slide-controls");
    footer.append(button(text.previous, "‹", () => move(-1)), button(text.next, "›", () => move(1)));
    header.append(close);
    const sponsor = node("span", "mb-1 w-fit rounded-full border border-rule bg-card px-2 py-0.5 text-xs font-semibold text-muted", "Sponsor");
    sponsor.hidden = true;
    frame.append(sponsor, viewport, footer, header);

    let active = [];
    let displayed;
    let interval;
    let visibility;
    let destroyed = false;
    function destroy(collapse = false) {
      destroyed = true;
      clearInterval(interval);
      visibility?.disconnect();
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      frame.remove();
      if (right) {
        if (collapse) {
          layout.setAttribute("data-ads-collapsing", "");
          setTimeout(() => layout.removeAttribute("data-ads-collapsing"), 300);
        }
        layout.removeAttribute("data-ads-right");
      }
    }

    function move(delta) {
      if (active.length < 2) return;
      current = (current + delta + active.length) % active.length;
      lastTurn = performance.now();
      update();
    }

    function update(collapse = false) {
      if (destroyed) return;
      const existing = active[current];
      const eligible = banners.filter((item) => !unavailable.has(item.id) && clicks(item.id) < settings.closeClicks &&
        Date.parse(item.expiresAt) > elapsed() && (!settings.frequencyCap || displayed === item.id || sessionViews(item.id) < settings.frequencyCap));
      active = eligible.some((banner) => !banner.fallback) ? eligible.filter((banner) => !banner.fallback) : eligible;
      if (!active.length) {
        destroy(collapse);
        return;
      }
      current = Math.max(0, active.indexOf(existing));
      const banner = active[current];
      footer.hidden = active.length < 2;
      if (displayed === banner.id) return;
      displayed = banner.id;
      sponsor.hidden = !banner.sponsor;
      visibility?.disconnect();

      if (right) viewport.style.aspectRatio = banner.width + " / " + banner.height;
      const img = node("img", "mx-auto block h-full w-full object-contain");
      Object.assign(img, { src: banner.image, alt: banner.name, width: banner.width, height: banner.height, draggable: false, loading: "lazy", decoding: "async" });
      if (banner.url) {
        const anchor = node("a", "block h-full");
        Object.assign(anchor, { href: banner.url, target: "_blank", rel: "sponsored noopener noreferrer", draggable: false });
        const countClick = (event) => {
          if (!event.defaultPrevented && (event.type === "click" || event.button === 1)) track(banner, "click", audience, update);
        };
        anchor.addEventListener("click", countClick);
        anchor.addEventListener("auxclick", countClick);
        anchor.append(img);
        viewport.replaceChildren(anchor);
      } else viewport.replaceChildren(img);
      if (!reduced.matches && settings.transition !== "none") {
        const starts = settings.transition === "slide" ? { opacity: 0, transform: "translateX(12%)" } : { opacity: 0 };
        img.animate([starts, { opacity: 1, transform: "translateX(0)" }], { duration: 240, easing: "ease-out" });
      }
      img.addEventListener("error", () => {
        unavailable.add(banner.id);
        update();
      }, { once: true });
      if (!seen.has(banner.id) || settings.frequencyCap) {
        let inView = false;
        let counted = false;
        function markView() {
          if (!inView || document.hidden || !img.complete || !img.naturalWidth || !img.isConnected || counted) return;
          counted = true;
          visibility.disconnect();
          if (settings.frequencyCap) sessionViews(banner.id, true);
          if (!seen.has(banner.id)) {
            seen.add(banner.id);
            track(banner, "view", audience, update);
          }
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
      layout.removeAttribute("data-ads-collapsing");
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

    interval = setInterval(() => {
      update();
      if (!frame.isConnected) return;
      if (!document.hidden && !reduced.matches && !pointer && !frame.matches(":focus-within") && (!settings.pauseOnHover || !frame.matches(":hover")) &&
        performance.now() - lastTurn >= settings.interval * 1000) move(1);
    }, 250);
    return destroy;
  }

  let mounted = [];
  let generation = 0;
  let nextStart;
  let request;
  function loadAds() {
    const current = ++generation;
    const audience = context();
    clearTimeout(nextStart);
    request?.abort();
    if (!desktop.matches) {
      mounted.forEach((destroy) => destroy());
      mounted = [];
      return;
    }
    request = new AbortController();
    fetch("/api/public/ads?" + new URLSearchParams(audience), { cache: "no-store", signal: request.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then((settings) => {
      if (current !== generation) return;
      const loaded = performance.now();
      mounted.forEach((destroy) => destroy());
      mounted = [];
      const elapsed = () => settings.now + performance.now() - loaded;
      const refreshAt = Math.min(settings.nextStart ?? Infinity, settings.banners.some((banner) => banner.capped) ? elapsed() + 30_000 : Infinity);
      if (Number.isFinite(refreshAt)) nextStart = setTimeout(loadAds, Math.min(2_147_483_647, Math.max(1, refreshAt - elapsed())));
      for (const position of ["top", "middle", "bottom", "right"]) {
        const banners = settings.banners.filter((banner) => banner.position === position);
        if (banners.length) mounted.push(mount(position, banners, settings, elapsed, audience));
      }
    }).catch(() => {});
  }
  loadAds();
  desktop.addEventListener("change", loadAds);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadAds(); });
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    mounted.forEach((destroy) => destroy());
    mounted = [];
    loadAds();
  });
})();
