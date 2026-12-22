function initializeTranslation() {
  const control = document.querySelector("[data-public-translate]");
  if (!control || control.dataset.initialized) return;
  control.dataset.initialized = "true";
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
      resetTranslation();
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
      const url = new URL("https://translate.google.com/translate");
      url.search = new URLSearchParams({ sl: "auto", tl: selected, u: location.href });
      window.open(url.href, "_blank", "noopener,noreferrer");
    }
  });
  function resetTranslation() {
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
  }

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
        "af": "za", "sq": "al", "am": "et", "ar": "sa", "hy": "am", "az": "az", "eu": "es",
        "be": "by", "bn": "bd", "bs": "ba", "bg": "bg", "ca": "es", "ceb": "ph", "ny": "mw",
        "zh-cn": "cn", "zh-tw": "tw", "co": "fr", "hr": "hr", "cs": "cz", "da": "dk", "nl": "nl",
        "en": "us", "eo": "eo", "et": "ee", "tl": "ph", "fi": "fi", "fr": "fr", "fy": "nl",
        "gl": "es", "ka": "ge", "de": "de", "el": "gr", "gu": "in", "ht": "ht", "ha": "ng",
        "haw": "us", "iw": "il", "hi": "in", "hmn": "la", "hu": "hu", "is": "is", "ig": "ng",
        "id": "id", "ga": "ie", "it": "it", "ja": "jp", "jw": "id", "kn": "in", "kk": "kz",
        "km": "kh", "ko": "kr", "ku": "iq", "ky": "kg", "lo": "la", "la": "va", "lv": "lv",
        "lt": "lt", "lb": "lu", "mk": "mk", "mg": "mg", "ms": "my", "ml": "in", "mt": "mt",
        "mi": "nz", "mr": "in", "mn": "mn", "my": "mm", "ne": "np", "no": "no", "ps": "af",
        "fa": "ir", "pl": "pl", "pt": "pt", "pa": "in", "ro": "ro", "ru": "ru", "sm": "ws",
        "gd": "gb-sct", "sr": "rs", "st": "ls", "sn": "zw", "sd": "pk", "si": "lk", "sk": "sk",
        "sl": "si", "so": "so", "es": "es", "su": "id", "sw": "ke", "sv": "se", "tg": "tj",
        "ta": "in", "te": "in", "th": "th", "tr": "tr", "uk": "ua", "ur": "pk", "uz": "uz",
        "vi": "vn", "cy": "gb-wls", "xh": "za", "yi": "il", "yo": "ng", "zu": "za", "zh": "cn",
        "fil": "ph", "he": "il", "jv": "id", "nb": "no", "rw": "rw", "pt-br": "br", "or": "in",
        "tt": "ru", "tk": "tm", "ug": "cn",
      };
      for (const option of select.options) {
        const code = option.value.split("|").at(-1);
        if (option.disabled || !/^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(code)) continue;
        const existing = languages.find(item => item.lang === code);
        if (existing) {
          existing.dataset.option = option.value;
          continue;
        }
        const button = languages[0].cloneNode(false);
        button.lang = button.dataset.translateLanguage = code;
        button.dataset.testid = "public-language-" + code + "-button";
        button.dataset.option = option.value;
        const flag = document.createElement("img");
        flag.src = "/flags/" + (flags[code.toLowerCase()] || "xx") + ".svg";
        flag.width = 20;
        flag.height = 15;
        flag.loading = "lazy";
        flag.decoding = "async";
        flag.alt = "";
        button.append(flag, option.textContent);
        status.before(button);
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
