import { copyText } from "../../../public/public-copy.js";
import { codeLanguage, codeLanguageLabel, codeLanguages, knownCodeLanguage, type CodeToolChange } from "../../lib/code-language";
import { isMermaidLanguage } from "./mermaid-source";

const paths = {
  chevron: "m6 9 6 6 6-6",
  copy: "M8 8h12v12H8zM4 16V4h12",
  check: "m5 12 4 4L19 6",
  wrap: "M3 5h18M3 11h13a4 4 0 0 1 0 8h-4m3-3-3 3 3 3M3 19h5",
  menu: "M5 12h.1m6.9 0h.1m6.9 0h.1",
};

function glyph(name: keyof typeof paths) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

function control(label: string, icon?: keyof typeof paths) {
  const button = document.createElement("button");
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  if (icon) button.append(glyph(icon));
  return button;
}

class CodeToolbar extends HTMLElement {
  static observedAttributes = ["data-language", "data-wrap-code"];
  #languageButton = control("Bahasa kode");
  #wrapButton = control("Wrap code", "wrap");

  get #pre() { return this.parentElement?.querySelector("pre"); }
  get #language() { return this.dataset.language || "text"; }

  connectedCallback() {
    if (this.childElementCount) return;
    const pre = this.#pre;
    const editable = this.hasAttribute("data-code-editor");
    const en = this.closest<HTMLElement>("[data-article-presentation]")?.dataset.uiLanguage === "en";
    const copyLabel = editable ? "Salin kode" : en ? "Copy" : "Salin";
    const copied = en && !editable ? "Copied" : "Tersalin";
    const failed = en && !editable ? "Could not copy code" : "Kode gagal disalin";
    const copy = control(copyLabel, "copy");
    const resetCopy = () => {
      delete copy.dataset.copied;
      copy.title = copyLabel;
      copy.setAttribute("aria-label", copyLabel);
      copy.replaceChildren(glyph("copy"));
      if (!editable) copy.append(document.createTextNode(copyLabel));
    };
    resetCopy();
    const status = document.createElement("span");
    status.className = "sr-only";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    let copyTimer: ReturnType<typeof setTimeout>;
    copy.addEventListener("click", async () => {
      const value = pre?.querySelector("code")?.textContent ?? "";
      try {
        if (editable) await navigator.clipboard.writeText(value);
        else await copyText(value);
        copy.title = copied;
        copy.setAttribute("aria-label", copied);
        const label = document.createTextNode(copied);
        if (editable) copy.replaceChildren(glyph("check"), label);
        else copy.replaceChildren(label, glyph("check"));
        if (!editable) copy.dataset.copied = "";
        status.textContent = copied;
      } catch {
        copy.title = failed;
        status.textContent = failed;
      }
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { resetCopy(); status.textContent = ""; }, 2000);
    });
    this.setAttribute("translate", "no");
    this.setAttribute("role", "group");
    this.setAttribute("aria-label", en && !editable ? "Code block controls" : "Kontrol blok kode");
    if (!editable) {
      const language = document.createElement("span");
      language.className = "article-code-language";
      language.textContent = this.#language === "text" ? en ? "Code" : "Kode" : codeLanguageLabel(this.#language);
      this.append(language, copy, status);
      return;
    }

    const languageLabel = "Bahasa kode";
    const change = (value: CodeToolChange) => {
      this.dispatchEvent(new CustomEvent("article-code-change", { detail: value, bubbles: true }));
    };
    this.#languageButton.setAttribute("aria-label", languageLabel);
    const languagePanel = this.#panel(this.#languageButton, languageLabel);
    this.#languageButton.addEventListener("click", () => {
      if (languagePanel.matches(":popover-open")) { languagePanel.hidePopover(); return; }
      const search = document.createElement("input");
      search.type = "search";
      search.maxLength = 40;
      search.placeholder = "Search for a language...";
      search.setAttribute("aria-label", search.placeholder);
      const choices = document.createElement("div");
      choices.className = "code-toolbar-choices";

      const select = (value: string) => {
        languagePanel.hidePopover();
        this.#languageButton.focus();
        void change({ language: value });
      };
      const refresh = () => {
        const query = search.value.trim().toLowerCase();
        const current = knownCodeLanguage(this.#language)?.[0] ?? this.#language;
        const options = codeLanguages.filter(([id, label, aliases]) => [id, label, ...aliases].some((entry) => entry.toLowerCase().includes(query)));
        const buttons = options.map(([id, label]) => {
          const selected = current === id;
          const button = control(label);
          button.textContent = label;
          button.setAttribute("aria-pressed", String(selected));
          if (selected) button.append(glyph("check"));
          button.addEventListener("click", () => select(id));
          return button;
        });
        if (!knownCodeLanguage(this.#language) && this.#language.toLowerCase().includes(query)) {
          const currentButton = control(this.#language);
          currentButton.textContent = this.#language;
          currentButton.setAttribute("aria-pressed", "true");
          currentButton.append(glyph("check"));
          currentButton.addEventListener("click", () => select(this.#language));
          buttons.unshift(currentButton);
        }
        const custom = codeLanguage(search.value);
        if (custom && !knownCodeLanguage(custom) && custom.toLowerCase() !== this.#language.toLowerCase()) {
          const add = control("Gunakan bahasa kustom " + custom);
          add.textContent = "Gunakan “" + custom + "”";
          add.addEventListener("click", () => select(custom));
          buttons.push(add);
        }
        choices.replaceChildren(...buttons);
      };
      search.addEventListener("input", refresh);
      search.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          choices.querySelector("button")?.focus();
        } else if (event.key === "Enter") {
          event.preventDefault();
          const exact = knownCodeLanguage(search.value);
          if (exact) select(exact[0]);
          else if (choices.childElementCount === 1) choices.querySelector("button")?.click();
          else if (codeLanguage(search.value)) select(search.value.trim());
        }
      });
      choices.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const options = [...choices.querySelectorAll("button")];
        const next = options.indexOf(event.target as HTMLButtonElement) + (event.key === "ArrowDown" ? 1 : -1);
        (options[next] ?? search).focus();
      });
      languagePanel.replaceChildren(search, choices);
      refresh();
      this.#show(languagePanel, search);
    });

    this.#wrapButton.addEventListener("click", () => void change({ wrapCode: this.dataset.wrapCode !== "true" }));

    const more = control("Opsi blok kode", "menu");
    const optionsPanel = this.#panel(more, more.title);
    more.addEventListener("click", () => {
      if (optionsPanel.matches(":popover-open")) { optionsPanel.hidePopover(); return; }
      const action = (label: string, run: () => void) => {
        const button = control(label);
        button.textContent = label;
        button.addEventListener("click", () => { optionsPanel.hidePopover(); more.focus(); run(); });
        return button;
      };
      const input = document.createElement("input");
      input.placeholder = "Caption / nama file";
      input.setAttribute("aria-label", input.placeholder);
      input.value = pre?.dataset.filename ?? "";
      input.maxLength = 100;
      const save = action("Simpan caption", () => void change({ filename: input.value.trim() }));
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") { event.preventDefault(); save.click(); }
      });
      optionsPanel.replaceChildren(input, save, action("Hapus blok kode", () => void change({ remove: true })));
      this.#show(optionsPanel, optionsPanel.querySelector("input, button"));
    });
    this.append(this.#languageButton, copy, this.#wrapButton, more, languagePanel, optionsPanel, status);
    this.attributeChangedCallback();
  }

  attributeChangedCallback() {
    const text = document.createElement("span");
    text.textContent = codeLanguageLabel(this.#language);
    this.#languageButton.replaceChildren(text, glyph("chevron"));
    this.#languageButton.title = text.textContent;
    this.#wrapButton.setAttribute("aria-pressed", String(this.dataset.wrapCode === "true"));
  }

  #panel(trigger: HTMLButtonElement, label: string) {
    const panel = document.createElement("div");
    panel.className = "code-toolbar-panel";
    panel.popover = "auto";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", label);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    panel.addEventListener("toggle", () => {
      trigger.setAttribute("aria-expanded", String(panel.matches(":popover-open")));
    });
    return panel;
  }

  #show(panel: HTMLElement, target: HTMLElement | null) {
    panel.showPopover();
    const controller = new AbortController();
    const position = () => {
      const rect = this.getBoundingClientRect();
      panel.style.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, rect.right - panel.offsetWidth)) + "px";
      panel.style.top = Math.max(8, rect.bottom + panel.offsetHeight + 12 <= innerHeight
        ? rect.bottom + 4 : rect.top - panel.offsetHeight - 4) + "px";
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    addEventListener("scroll", position, { capture: true, signal: controller.signal });
    addEventListener("resize", position, { signal: controller.signal });
    panel.addEventListener("toggle", () => {
      if (panel.matches(":popover-open")) return;
      controller.abort();
      observer.disconnect();
    }, { signal: controller.signal });
    target?.focus({ preventScroll: true });
  }
}

customElements.define("article-code-toolbar", CodeToolbar);

const diagrams = new Map<HTMLElement, (() => void) | null>();

function installPublicTools(root: ParentNode) {
  for (const code of root.querySelectorAll<HTMLElement>("[data-article-body] pre:not([data-math]) > code")) {
    const pre = code.parentElement;
    if (!(pre instanceof HTMLPreElement)) continue;
    if (pre.closest(".mermaid-source")) continue;
    let block = pre.parentElement!;
    if (!block.classList.contains("article-code-block")) {
      block = document.createElement("div");
      block.className = "article-code-block";
      const toolbar = document.createElement("article-code-toolbar");
      toolbar.dataset.language = pre.dataset.language || code.className.match(/(?:^|\s)language-([^\s]+)/)?.[1] || "text";
      block.dataset.codeReadOnly = "";
      pre.setAttribute("translate", "no");
      pre.before(block);
      block.append(toolbar, pre);
    }
    const mermaid = isMermaidLanguage(pre.dataset.language, code.className) || isMermaidLanguage(code.dataset.language);
    if (diagrams.has(block) || !mermaid) continue;
    const host = document.createElement("div");
    host.dataset.mermaidMount = "";
    block.append(host);
    diagrams.set(block, null);
    const locale = block.closest<HTMLElement>("[data-article-presentation]")?.dataset.uiLanguage === "en" ? "en" : "id";
    import("./mermaid-island").then(({ mountMermaid }) => {
      if (host.isConnected) diagrams.set(block, mountMermaid(host, pre, code.textContent ?? "", locale));
    }).catch(() => host.remove());
  }
}

installPublicTools(document);
new MutationObserver((records) => {
  if (records.some(record => record.removedNodes.length)) {
    for (const [block, unmount] of diagrams) {
      if (block.isConnected) continue;
      unmount?.();
      diagrams.delete(block);
    }
  }
  if (records.some((record) => Array.from(record.addedNodes).some((node) => node instanceof HTMLElement &&
    (node.matches("[data-article-body], pre") || node.querySelector("[data-article-body], pre"))))) installPublicTools(document);
}).observe(document.body, { childList: true, subtree: true });
