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
  const wide = matchMedia("(min-width: 1280px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const dismissed = new Set();
  const seen = new Set();
  const closed = new Map();
  const lastClosed = new Map();
  const unavailable = new Set();
  const context = () => ({ page, ...(category ? { category } : {}), device: desktop.matches ? "desktop" : tablet.matches ? "tablet" : "mobile" });

  function track(banner, event, audience, update) {
    void fetch("/api/public/ads", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ ...audience, id: banner.id, event }),
    }).then((response) => {
      if (update && response.headers.get("X-Ad-Unavailable") === "1") {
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
    const slot = article && layout.querySelector('[data-ad-slot="' + position + '"]');
    if (article && !slot) return () => {};
    let current = 0;
    let pointer;
    let lastTurn = performance.now();
    let suppressClick = false;
    const clicks = (id) => closed.get(id) ?? 0;

    const frame = node(right ? "aside" : "section", "article-ad min-w-0");
    frame.dataset.adPosition = position;
    frame.dataset.testid = "article-" + position + "-ad";
    frame.setAttribute("aria-label", text.ad);
    const close = button(text.close, "×", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const banner = active[current];
      const now = performance.now();
      if (!banner || now - (lastClosed.get(position) ?? -Infinity) < settings.closeDelay * 1000) return;
      lastClosed.set(position, now);
      closed.set(banner.id, clicks(banner.id) + 1);
      if (clicks(banner.id) === settings.closeClicks) track(banner, "dismiss", audience);
      if (right && clicks(banner.id) >= settings.closeClicks) { dismissed.add(position); destroy(true); }
      else update(true);
    });
    close.className = "ad-close-button";
    close.dataset.testid = "article-" + position + "-ad-close";
    close.removeAttribute("title");
    const viewport = node("div", "article-ad-image overflow-hidden");
    const footer = node("div", "ad-slide-controls");
    footer.append(button(text.previous, "‹", () => move(-1)), button(text.next, "›", () => move(1)));
    frame.append(viewport, footer);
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
      if (slot) slot.hidden = true;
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
      visibility?.disconnect();
      const small = audience.device !== "desktop";
      const size = small ? banner.mobile : banner;
      if (!article) frame.style.maxWidth = size.width + "px";
      viewport.style.maxHeight = banner.kind === "image" ? size.height + "px" : "";
      viewport.style.aspectRatio = size.width + " / " + size.height;
      const promo = banner.kind === "promo";
      viewport.classList.toggle("ad-promo", promo);
      const img = promo ? node("div", "ad-message") : node("img", "block h-auto w-full max-w-full");
      if (promo) {
        img.append(node("strong", "", banner.headline), node("span", "", banner.description), node("b", "", banner.cta));
      } else {
        img.style.objectFit = banner.fit;
        img.style.maxHeight = size.height + "px";
        Object.assign(img, { src: small && banner.mobileImageUrl || banner.image, alt: banner.alt || banner.name,
          width: size.width, height: size.height, draggable: false, loading: "lazy", decoding: "async", referrerPolicy: "no-referrer" });
      }
      if (banner.url) {
        const anchor = node("a", "block w-full max-w-full");
        anchor.setAttribute("aria-label", text.ad);
        Object.assign(anchor, { href: banner.url, target: "_blank", rel: "sponsored noopener noreferrer", draggable: false });
        const countClick = (event) => {
          if (!event.defaultPrevented && (event.type === "click" || event.button === 1)) track(banner, "click", audience, update);
        };
        anchor.addEventListener("click", countClick);
        anchor.addEventListener("auxclick", countClick);
        anchor.append(img);
        viewport.replaceChildren(anchor);
      } else viewport.replaceChildren(img);
      viewport.append(close);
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
          if (!inView || document.hidden || (!promo && (!img.complete || !img.naturalWidth)) || !img.isConnected || counted) return;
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
      if (!event.isPrimary || event.button !== 0 || close.contains(event.target)) return;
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
    if (slot) {
      slot.hidden = false;
      slot.replaceChildren(frame);
      if (right) layout.setAttribute("data-ads-right", "");
    } else if (position === "right") {
      layout.removeAttribute("data-ads-collapsing");
      layout.setAttribute("data-ads-right", "");
      layout.append(frame);
    } else if (position === "top") {
      body.prepend(frame);
    } else if (position === "bottom") {
      body.append(frame);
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

  function vacancy(slot, position, audience, settings) {
    const right = position === "right";
    const small = audience.device !== "desktop";
    const size = small ? position === "top" ? "320×100" : "300×250" : right ? "300×600" : "728×90";
    const frame = node("section", "article-ad");
    frame.dataset.adPosition = position;
    frame.dataset.testid = "article-" + position + "-ad";
    const link = node("a", "ad-message ad-promo");
    link.setAttribute("aria-label", text.ad);
    link.href = en ? "/mau-iklan?lang=en" : "/mau-iklan";
    link.append(node("strong", "", en ? "Ad space available" : "Ruang Iklan Tersedia"),
      node("span", "", size), node("b", "", en ? "Advertise →" : "Mau Iklan →"));
    link.style.aspectRatio = size.replace("×", "/");
    if (!right) link.style.aspectRatio = "auto";
    frame.setAttribute("aria-label", text.ad);
    const viewport = node("div", "article-ad-image ad-vacancy");
    const close = button(text.close, "×", event => {
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (now - (lastClosed.get(position) ?? -Infinity) < settings.closeDelay * 1000) return;
      lastClosed.set(position, now);
      const key = "vacancy:" + position;
      closed.set(key, (closed.get(key) || 0) + 1);
      if (closed.get(key) >= settings.closeClicks) { dismissed.add(position); destroy(); }
    });
    close.className = "ad-close-button";
    close.dataset.testid = "article-" + position + "-ad-close";
    viewport.append(link, close);
    frame.append(viewport);
    slot.hidden = false;
    slot.replaceChildren(frame);
    if (right) layout.setAttribute("data-ads-right", "");
    return destroy;
    function destroy() {
      slot.hidden = true;
      frame.remove();
      if (right) layout.removeAttribute("data-ads-right");
    };
  }

  let mounted = [];
  let generation = 0;
  let nextStart;
  let request;
  let initial = layout.dataset.adPlan ? JSON.parse(layout.dataset.adPlan) : null;
  layout.removeAttribute("data-ad-plan");
  function loadAds() {
    const current = ++generation;
    const audience = context();
    clearTimeout(nextStart);
    request?.abort();
    if (!article && !desktop.matches) {
      mounted.forEach((destroy) => destroy());
      mounted = [];
      return;
    }
    request = new AbortController();
    const delivery = initial ? Promise.resolve(initial) : fetch("/api/public/ads?" + new URLSearchParams(audience), { cache: "no-store", signal: request.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    });
    initial = null;
    delivery.then((settings) => {
      if (current !== generation) return;
      const loaded = performance.now();
      mounted.forEach((destroy) => destroy());
      mounted = [];
      const elapsed = () => settings.now + performance.now() - loaded;
      const refreshAt = Math.min(settings.nextStart ?? Infinity, settings.banners.some((banner) => banner.capped) ? elapsed() + 30_000 : Infinity);
      if (Number.isFinite(refreshAt)) nextStart = setTimeout(loadAds, Math.min(2_147_483_647, Math.max(1, refreshAt - elapsed())));
      for (const position of ["top", "middle", "bottom", "right"]) {
        const slot = article && layout.querySelector('[data-ad-slot="' + position + '"]');
        if (dismissed.has(position) || (article && (!slot || (position === "right" && !wide.matches)))) {
          if (position === "right") layout.removeAttribute("data-ads-right");
          continue;
        }
        const banners = settings.banners.filter((banner) => banner.position === position && banner.devices[audience.device]);
        if (!banners.length && slot && settings.vacancies.includes(position) && (position !== "right" || wide.matches)) {
          mounted.push(vacancy(slot, position, audience, settings));
        }
        if (banners.length) mounted.push(mount(position, banners, settings, elapsed, audience));
      }
    }).catch(() => {});
  }
  loadAds();
  for (const query of [desktop, tablet, wide]) query.addEventListener("change", loadAds);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadAds(); });
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    mounted.forEach((destroy) => destroy());
    mounted = [];
    loadAds();
  });
})();
