let shellController;
function bindPublicShell() {
  shellController?.abort();
  const header = document.querySelector("[data-public-header]");
  if (!header) return;
  shellController = new AbortController();
  const { signal } = shellController;
  const topButton = document.querySelector("[data-scroll-top]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const shell = header.closest(".public-shell");
  const syncHeader = () => shell.style.setProperty("--public-header-height", Math.ceil(header.getBoundingClientRect().height) + "px");
  const observer = new ResizeObserver(syncHeader);
  observer.observe(header);
  signal.addEventListener("abort", () => observer.disconnect());
  syncHeader();

  const art = shell.querySelectorAll(".public-hero, .public-newsletter");
  const root = document.documentElement;
  const ease = "cubic-bezier(.22,1,.36,1)";
  let frame;
  const update = () => {
    frame = 0;
    header.toggleAttribute("data-scrolled", scrollY > 24);
    topButton?.classList.toggle("is-visible", scrollY > 420);
    if (reducedMotion.matches) return;
    for (const section of art) {
      const rect = section.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) continue;
      const offset = (innerHeight - rect.top * 2 - rect.height) / (innerHeight + rect.height);
      section.style.setProperty("--drift", (offset * 16).toFixed(2) + "px");
    }
  };
  const schedule = () => { frame ||= requestAnimationFrame(update); };
  for (const event of ["scroll", "resize", "pageshow"]) addEventListener(event, schedule, { passive: true, signal });
  const motion = () => {
    root.classList.toggle("motion-ready", !reducedMotion.matches);
    schedule();
  };
  reducedMotion.addEventListener("change", motion, { signal });
  motion();
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    root.classList.remove("motion-ready");
  });
  if ("IntersectionObserver" in window && !reducedMotion.matches && shell.animate) {
    const reveal = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        reveal.unobserve(target);
        if (reducedMotion.matches || target.matches(":focus-within")) continue;
        const column = target.matches(".public-post-card")
          ? Math.round((target.offsetLeft - target.parentElement.firstElementChild.offsetLeft) / Math.max(1, target.offsetWidth)) : 0;
        target.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
          { duration: 500, easing: ease, delay: Math.min(240, column * 50), fill: "backwards" });
      }
    }, { rootMargin: "0px 0px 32px" });
    const targets = shell.querySelectorAll(".public-section-header,.public-post-card,.public-about > *,.public-newsletter,.public-footer-grid > *");
    for (const target of targets) if (target.getBoundingClientRect().top >= innerHeight) reveal.observe(target);
    signal.addEventListener("abort", () => reveal.disconnect());
  }
  shell.addEventListener("click", event => {
    const emoji = event.target.closest("[data-reaction]")?.firstElementChild;
    if (!reducedMotion.matches) emoji?.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], 270);
  }, { signal });
  topButton?.addEventListener("click", () => {
    header.querySelector("a")?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
  }, { signal });

  for (const form of shell.querySelectorAll("[data-public-search]")) {
    const input = form.querySelector("input[type=search]");
    const clear = form.querySelector("[data-search-clear]");
    const reflect = () => { clear.hidden = !input.value; };
    input.addEventListener("input", reflect, { signal });
    addEventListener("pageshow", reflect, { signal });
    clear.addEventListener("click", () => {
      input.value = "";
      input.focus();
      reflect();
    }, { signal });
    reflect();
  }

  for (const sort of shell.querySelectorAll("[data-public-sort]")) {
    sort.addEventListener("change", () => sort.form.requestSubmit(), { signal });
  }

  const selects = shell.querySelectorAll("select[data-single-select]");
  if (selects.length) void import("/code-tools/single-select.js").then(({ mountSingleSelect }) => {
    if (signal.aborted) return;
    for (const select of selects) {
      if (!select.isConnected) continue;
      const control = mountSingleSelect(select);
      signal.addEventListener("abort", control.destroy, { once: true });
    }
  }).catch(() => { /* Keep the native controls if the module cannot load. */ });

  const drawer = header.querySelector("[data-mobile-menu]");
  const nav = header.querySelector(".public-main-nav");
  const search = header.querySelector(".public-header-search");
  const language = header.querySelector(".notranslate");
  const desktop = matchMedia("(min-width: 1024px)");
  const articles = nav.querySelector(".public-articles");
  const categories = articles.querySelector("details");
  const articleLink = articles.querySelector("a");
  let closeTimer;
  articles.addEventListener("pointerenter", event => {
    if (!desktop.matches || event.pointerType !== "mouse") return;
    clearTimeout(closeTimer);
    categories.open = true;
  }, { signal });
  articles.addEventListener("pointerleave", () => {
    closeTimer = setTimeout(() => {
      if (desktop.matches && !articles.matches(":focus-within")) categories.open = false;
    }, 180);
  }, { signal });
  signal.addEventListener("abort", () => clearTimeout(closeTimer));
  categories.querySelector("summary").addEventListener("click", event => {
    if (desktop.matches && event.detail && categories.open && matchMedia("(hover:hover)").matches) {
      event.preventDefault();
      categories.querySelector("[role=menuitem]").focus();
    }
  }, { signal });
  articleLink.addEventListener("focus", () => { if (desktop.matches) categories.open = true; }, { signal });
  for (const menu of [categories, language]) {
    const area = menu === categories ? articles : menu;
    const trigger = menu.querySelector("summary");
    const sync = () => trigger.setAttribute("aria-expanded", String(menu.open));
    sync();
    menu.addEventListener("toggle", sync, { signal });
    area.addEventListener("focusout", event => {
      if (!area.contains(event.relatedTarget) && (desktop.matches || menu === language)) menu.open = false;
    }, { signal });
    area.addEventListener("keydown", event => {
      if (event.target.matches("select") || !["ArrowDown","ArrowUp","Home","End"].includes(event.key)) return;
      event.preventDefault();
      menu.open = true;
      const items = [...menu.querySelectorAll("a,button")];
      const index = items.indexOf(event.target);
      const next = event.key === "Home" ? 0 : event.key === "End" ? -1 :
        event.key === "ArrowDown" ? (index + 1) % items.length : index <= 0 ? -1 : index - 1;
      items.at(next)?.focus();
    }, { signal });
  }
  language.addEventListener("click", event => {
    if (event.target.closest("[data-translate-language]")) {
      language.open = false;
      language.querySelector("summary").focus();
    }
  }, { signal });
  for (const item of [categories, language, search]) {
    item.addEventListener("toggle", () => {
      if (desktop.matches && item.open) {
        for (const other of [categories, language, search]) if (other !== item) other.open = false;
      }
    }, { signal });
  }
  const placeLanguage = () => {
    categories.open = language.open = drawer.open = false;
    if (desktop.matches) search.after(language);
    else nav.append(language);
  };
  placeLanguage();
  desktop.addEventListener("change", placeLanguage, { signal });
  search.addEventListener("toggle", () => {
    if (search.open) search.querySelector("input[type=search]").focus();
  }, { signal });
  document.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
    event.preventDefault();
    for (const item of menus) if (item !== search) item.open = false;
    search.open = true;
    search.querySelector("input[type=search]").focus();
  }, { signal });
  const menus = [...header.querySelectorAll("[data-public-disclosure]"), drawer].filter(Boolean);
  for (const menu of menus) {
    const summary = menu.querySelector("summary");
    const contains = (target) => menu.contains(target) || (menu === categories && articles.contains(target)) || (menu === drawer && nav.contains(target));
    document.addEventListener("click", ({ target }) => {
      if (menu.open && !contains(target)) menu.open = false;
    }, { signal });
    header.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !menu.open || (!contains(event.target) && menu !== categories)) return;
      if (event.defaultPrevented) return;
      event.preventDefault();
      menu.open = false;
      summary.focus();
    }, { signal });
  }
}
addEventListener("public-shell:mount", bindPublicShell);
addEventListener("public-shell:unmount", () => shellController?.abort());
bindPublicShell();

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form.matches("#newsletter form")) return;
  event.preventDefault();
  if (form.dataset.state === "loading") return;
  const en = form.closest("[lang]").lang === "en";
  const messages = {
    invalid: en ? "Enter a valid email address." : "Masukkan alamat email yang valid.",
    loading: en ? "Submitting…" : "Memproses…",
    success: en ? "Check your inbox to confirm your subscription." : "Cek kotak masuk untuk mengonfirmasi langgananmu.",
    already_subscribed: en ? "You are already subscribed." : "Email kamu sudah berlangganan.",
    pending_config: en ? "Email saved. Delivery will start after mail setup and confirmation. You can follow via RSS for now." : "Email kamu sudah tercatat! Setelah server email terhubung, kami akan meminta konfirmasi. Sementara itu, kamu bisa ikuti lewat RSS.",
    error: en ? "Unable to process your request. Please try again later." : "Permintaan belum bisa diproses. Coba lagi nanti.",
    limited: en ? "Too many attempts. Try again later." : "Terlalu banyak percobaan. Coba lagi nanti.",
  };
  const email = form.elements.namedItem("email");
  const show = (state) => {
    form.dataset.state = state;
    form.querySelector("button").disabled = state === "loading";
    email.setAttribute("aria-invalid", String(state === "invalid"));
    form.querySelector("[role=status]").textContent = messages[state];
  };
  email.value = email.value.trim();
  if (!email.validity.valid) {
    show("invalid");
    email.focus();
    return;
  }
  show("loading");
  try {
    const response = await fetch(form.action, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))), signal: AbortSignal.timeout(30000),
    });
    const { status } = await response.json();
    show(Object.hasOwn(messages, status) ? status : "error");
  } catch { show("error"); }
});
