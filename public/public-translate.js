function initializeTranslation() {
  const control = document.querySelector("[data-public-translate]");
  if (!control || control.dataset.initialized) return;
  control.dataset.initialized = "true";
  const fallback = control.querySelector("[data-translate-fallback]");
  const url = new URL("https://translate.google.com/translate");
  url.search = new URLSearchParams({ sl: "auto", tl: navigator.language.split("-")[0], u: location.href });
  fallback.href = url.href;

  const target = control.querySelector("[data-translate-picker]");
  const language = control.closest("[lang]")?.getAttribute("lang") === "en" ? "en" : "id";
  const en = language === "en";
  const badge = control.querySelector("[data-current-language]");
  const languages = [...control.querySelectorAll("[data-translate-language]")];
  function showLanguage(selected) {
    if (!selected) return;
    if (badge) badge.textContent = selected.toUpperCase();
    languages.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.translateLanguage === selected)));
  }
  target.addEventListener("change", (event) => showLanguage(event.target.value?.split("|").at(-1)));
  control.addEventListener("click", (event) => {
    const button = event.target.closest("[data-translate-language]");
    if (!button) return;
    const selected = button.dataset.translateLanguage;
    if (selected === language) {
      control.querySelector("[data-translate-reset]").click();
      return;
    }
    const option = target.querySelector("select");
    if (button.dataset.option && option) {
      option.value = button.dataset.option;
      option.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    if (window.__GT?.translator) {
      window.__GT.translator.translate(language, selected);
      const select = target.querySelector("select");
      if (select && [...select.options].some(({ value }) => value === language + "|" + selected)) select.value = language + "|" + selected;
      showLanguage(selected);
    } else {
      url.searchParams.set("tl", selected);
      window.open(url.href, "_blank", "noopener,noreferrer");
    }
  });
  control.querySelector("[data-translate-reset]").addEventListener("click", () => {
    const legacy = /(?:^|;\s*)googtrans=/.test(document.cookie) ||
      document.querySelector("iframe.goog-te-banner-frame, iframe.VIpgJd-ZVi9od-ORHb-OEVmcd");
    const paths = new Set(["/", location.pathname]);
    for (let i = location.pathname.lastIndexOf("/"); i > 0; i = location.pathname.lastIndexOf("/", i - 1)) {
      paths.add(location.pathname.slice(0, i));
      paths.add(location.pathname.slice(0, i + 1));
    }
    const hostParts = location.hostname.split(".");
    const domains = ["", ...hostParts.slice(0, -1).map((_, index) => "; Domain=" + hostParts.slice(index).join("."))];
    if (legacy) {
      for (const path of paths) for (const domain of domains) document.cookie = "googtrans=; Max-Age=0; Path=" + path + domain;
    }
    try { localStorage.removeItem("__GT_TRANSLATE_LANGS"); } catch { /* Storage can be unavailable. */ }
    const select = target.querySelector("select");
    const original = language + "|" + language;
    const translator = window.__GT?.translator;
    if (legacy || (!translator && select?.value && select.value !== original)) {
      location.reload();
      return;
    }
    translator?.translate(language, language);
    if (select) select.value = original;
    showLanguage(language);
  });

  function load() {
    if (!control.open) return;
    control.removeEventListener("toggle", load);
    const status = control.querySelector("[data-translate-status]");
    status.textContent = en ? "Loading languages…" : "Memuat pilihan bahasa…";

    window.gtranslateSettings = {
      default_language: language,
      native_language_names: true,
      select_language_label: en ? "Select language" : "Pilih bahasa",
      wrapper_selector: "[data-translate-picker]",
    };
    const script = document.createElement("script");
    script.src = "https://cdn.gtranslate.net/widgets/latest/dropdown.js";
    script.referrerPolicy = "strict-origin-when-cross-origin";
    const observer = new MutationObserver(() => {
      const select = target.querySelector("select");
      if (!select) return;
      select.setAttribute("aria-label", window.gtranslateSettings.select_language_label);
      const flags = {
        fr: ["#002395","white","#ed2939"], it: ["#009246","white","#ce2b37"],
        de: ["black","#d00","#ffce00"], nl: ["#ae1c28","white","#21468b"],
        ru: ["white","#0039a6","#d52b1e"], uk: ["#0057b7","#ffdd00"],
        pl: ["white","#dc143c"],
      };
      for (const option of select.options) {
        const code = option.value.split("|").at(-1);
        if (!Object.hasOwn(flags, code) || languages.some(item => item.lang === code)) continue;
        const button = languages[0].cloneNode(false);
        button.lang = button.dataset.translateLanguage = code;
        button.dataset.testid = "public-language-" + code + "-button";
        button.dataset.option = option.value;
        const svg = languages[0].querySelector("svg").cloneNode(false);
        const vertical = code === "fr" || code === "it";
        const colors = flags[code];
        colors.forEach((color, index) => {
          const rect = document.createElementNS(svg.namespaceURI, "rect");
          rect.setAttribute("width", vertical ? 20 / colors.length : 20);
          rect.setAttribute("height", vertical ? 14 : 14 / colors.length);
          rect.setAttribute(vertical ? "x" : "y", index * (vertical ? 20 : 14) / colors.length);
          rect.setAttribute("fill", color);
          svg.append(rect);
        });
        button.append(svg, option.textContent);
        control.querySelector(".public-language-panel").insertBefore(button, target.parentElement);
        languages.push(button);
      }
      status.textContent = "";
      showLanguage(select.value?.split("|").at(-1) || language);
      clearTimeout(timeout);
      observer.disconnect();
    });
    function failed() {
      clearTimeout(timeout);
      observer.disconnect();
      status.textContent = en ? "Language picker unavailable." : "Pilihan bahasa belum tersedia.";
    }
    const timeout = setTimeout(failed, 8000);
    observer.observe(target, { childList: true, subtree: true });
    script.addEventListener("error", failed, { once: true });
    document.querySelectorAll("[data-article-body] pre, [data-article-body] code").forEach((code) => {
      code.setAttribute("translate", "no");
      code.classList.add("notranslate");
    });
    document.head.append(script);
  }
  control.addEventListener("toggle", load);
  load();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeTranslation, { once: true });
else initializeTranslation();
