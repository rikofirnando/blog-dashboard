import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom";

let nextId = 0;
const normalize = (text: string) => text.trim().toLocaleLowerCase();

export function matchSelectOption(labels: readonly string[], active: number, query: string) {
  if (!query || !labels.length) return -1;
  const repeated = [...query].every((char) => char === query[0]);
  const prefix = repeated ? query[0] : query;
  const start = Math.max(0, active + (repeated ? 1 : 0));
  const wrapped = [...labels.slice(start), ...labels.slice(0, start)];
  const match = wrapped.findIndex((label) => normalize(label).startsWith(prefix));
  return match < 0 ? -1 : (start + match) % labels.length;
}
const chevron = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>';
const check = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 4 4L19 6"/></svg>';

export function mountSingleSelect(source: HTMLSelectElement) {
  const id = source.id || "single-select-" + ++nextId;
  const testId = source.dataset.testid;
  const labels = Array.from(source.labels ?? []);
  const implicitLabels = labels.filter((label) => !label.htmlFor);
  const original = { id: source.id, tabIndex: source.getAttribute("tabindex"), hidden: source.getAttribute("aria-hidden") };
  const trigger = document.createElement("button");
  const display = document.createElement("span");
  const panel = document.createElement("div");
  const list = document.createElement("div");
  const error = document.createElement("span");
  const search = document.createElement("input");
  const empty = document.createElement("div");
  const listeners = new AbortController();
  const { signal } = listeners;

  trigger.id = id;
  trigger.type = "button";
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", id + "-options");
  display.className = "single-select-value";
  trigger.append(display);
  trigger.insertAdjacentHTML("beforeend", chevron);

  panel.hidden = true;
  panel.className = "single-select-panel";
  const topLayer = typeof panel.showPopover === "function";
  if (topLayer) panel.setAttribute("popover", "manual");
  list.id = id + "-options";
  list.className = "single-select-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-labelledby", id);
  search.type = "search";
  search.autocomplete = "off";
  search.className = "single-select-search";
  search.setAttribute("role", "combobox");
  search.setAttribute("aria-autocomplete", "list");
  search.setAttribute("aria-controls", list.id);
  search.setAttribute("aria-expanded", "true");
  empty.className = "single-select-empty";
  empty.setAttribute("role", "status");
  panel.append(search, list, empty);
  error.id = id + "-error";
  error.className = "single-select-error";
  error.setAttribute("aria-live", "polite");
  error.hidden = true;

  const wasFocused = document.activeElement === source;
  source.removeAttribute("id");
  source.classList.add("single-select-source");
  source.setAttribute("aria-hidden", "true");
  source.tabIndex = -1;
  source.after(trigger, error);
  for (const label of implicitLabels) label.htmlFor = id;

  let options: HTMLOptionElement[] = [];
  let rows: HTMLElement[] = [];
  let available: number[] = [];
  let active = -1;
  let openListeners: AbortController | undefined;
  let stopPositioning: (() => void) | undefined;
  let removePanel: ReturnType<typeof setTimeout> | undefined;
  let typed = "";
  let typedAt = 0;

  const focusTarget = () => search.hidden ? trigger : search;
  const setAttribute = (name: string, value: string | null) => {
    if (value === null) trigger.removeAttribute(name);
    else trigger.setAttribute(name, value);
  };

  function clearError() {
    error.hidden = true;
    trigger.removeAttribute("aria-invalid");
    setAttribute("aria-describedby", source.getAttribute("aria-describedby"));
  }

  function sync() {
    trigger.className = "single-select-trigger " + (source.dataset.selectClass ?? "");
    trigger.dataset.size = source.dataset.selectSize ?? "md";
    trigger.dataset.variant = source.dataset.selectVariant ?? "solid";
    trigger.toggleAttribute("data-placeholder", !!source.dataset.placeholder && !source.value);
    trigger.disabled = source.disabled;
    trigger.title = source.title;
    for (const attr of ["aria-labelledby", "aria-busy", "aria-keyshortcuts", "data-active"]) {
      setAttribute(attr, source.getAttribute(attr));
    }
    const label = source.getAttribute("aria-label") ?? (labels.map((element) => {
      const copy = element.cloneNode(true) as HTMLLabelElement;
      copy.querySelectorAll("select, button, [hidden], .single-select-error").forEach((node) => node.remove());
      return copy.textContent?.trim();
    }).filter(Boolean).join(" ") || null);
    setAttribute("aria-label", label);
    setAttribute("data-testid", source.dataset.selectTestid ?? testId ?? null);
    setAttribute("aria-required", source.required ? "true" : null);
    const content = source.parentElement?.querySelector("[data-single-select-display]");
    if (content) display.replaceChildren(...Array.from(content.childNodes, (child) => child.cloneNode(true)));
    else display.textContent = source.selectedOptions[0]?.label || source.dataset.placeholder || "";
    if (source.validity.valid || error.hidden) clearError();
    if (openListeners && trigger.matches(":disabled")) close();
    rows.forEach((row, index) => row.setAttribute("aria-selected", String(options[index].selected)));
  }

  function highlight(index: number, scroll = true) {
    rows[active]?.removeAttribute("data-highlighted");
    active = index;
    const row = rows[active];
    if (!row) {
      focusTarget().removeAttribute("aria-activedescendant");
      return;
    }
    row.dataset.highlighted = "";
    focusTarget().setAttribute("aria-activedescendant", row.id);
    if (scroll && !row.hidden) {
      const rowRect = row.getBoundingClientRect();
      const listRect = list.getBoundingClientRect();
      if (rowRect.top < listRect.top) list.scrollTop -= listRect.top - rowRect.top;
      if (rowRect.bottom > listRect.bottom) list.scrollTop += rowRect.bottom - listRect.bottom;
    }
  }

  function filter() {
    const query = normalize(search.value);
    available = [];
    rows.forEach((row, index) => {
      const option = options[index];
      row.hidden = !normalize(option.label).includes(query);
      if (!row.hidden && row.getAttribute("aria-disabled") !== "true") {
        available.push(index);
      }
    });
    empty.hidden = search.hidden || rows.some((row) => !row.hidden);
    highlight(available.includes(source.selectedIndex) ? source.selectedIndex : available[0] ?? -1);
  }

  function renderOptions() {
    options = Array.from(source.options);
    const previews = source.parentElement?.querySelector("[data-single-select-previews]");
    rows = options.map((option, index) => {
      const row = document.createElement("div");
      const label = document.createElement("span");
      row.id = list.id + "-" + index;
      row.className = "single-select-option";
      row.dataset.index = String(index);
      row.dataset.value = option.value;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(option.selected));
      row.setAttribute("aria-label", option.label);
      if (option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled)) {
        row.setAttribute("aria-disabled", "true");
      }
      label.textContent = option.label;
      const preview = previews?.children[index];
      if (preview?.childNodes.length) {
        label.replaceChildren(...Array.from(preview.childNodes, (child) => child.cloneNode(true)));
      }
      row.append(label);
      row.insertAdjacentHTML("beforeend", check);
      return row;
    });
    list.replaceChildren(...rows);
    filter();
  }

  function close(restoreFocus = false) {
    if (!openListeners) return;
    openListeners.abort();
    openListeners = undefined;
    stopPositioning?.();
    trigger.setAttribute("aria-expanded", "false");
    highlight(-1);
    if (topLayer && panel.matches(":popover-open")) panel.hidePopover();
    else panel.hidden = true;
    removePanel = setTimeout(() => panel.remove(), 200);
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function show(fromEnd = false) {
    if (openListeners || trigger.matches(":disabled")) return;
    // Keep dialog popovers inside the focus and outside-click boundary.
    const layer = trigger.closest('dialog, [role="dialog"], [popover]:popover-open') ?? document.fullscreenElement ?? document.body;
    clearTimeout(removePanel);
    const session = new AbortController();
    openListeners = session;
    const lang = trigger.closest<HTMLElement>("[lang]:not(html)")?.lang ||
      document.querySelector<HTMLElement>(".dashboard-workspace[lang]")?.lang || document.documentElement.lang;
    const english = lang.startsWith("en");
    panel.lang = lang;
    search.hidden = !source.hasAttribute("data-select-search");
    search.value = "";
    search.placeholder = english ? "Search options…" : "Cari pilihan…";
    search.setAttribute("aria-label", search.placeholder);
    empty.textContent = english ? "No options found" : "Tidak ada pilihan";
    typed = "";
    panel.style.visibility = "hidden";
    panel.hidden = false;
    layer.append(panel);
    if (topLayer) panel.showPopover();
    trigger.setAttribute("aria-expanded", "true");
    renderOptions();
    if (fromEnd && !available.includes(source.selectedIndex)) highlight(available.at(-1) ?? -1);

    stopPositioning = autoUpdate(trigger, panel, () => {
      void computePosition(trigger, panel, {
        placement: "bottom-start",
        strategy: "fixed",
        middleware: [
          offset(7), flip({ padding: 12 }), shift({ padding: 12 }),
          size({ padding: 12, apply({ availableHeight, availableWidth, rects }) {
            panel.style.minWidth = Math.min(rects.reference.width, Math.max(0, availableWidth)) + "px";
            panel.style.maxWidth = Math.max(0, availableWidth) + "px";
            panel.style.maxHeight = Math.min(320, Math.max(0, availableHeight)) + "px";
          } }),
        ],
      }).then(({ x, y, placement }) => {
        if (session.signal.aborted) return;
        if (!trigger.isConnected || !trigger.getClientRects().length) {
          close();
          return;
        }
        const firstPosition = panel.style.visibility === "hidden";
        panel.dataset.side = placement.startsWith("top") ? "top" : "bottom";
        Object.assign(panel.style, { left: x + "px", top: y + "px", visibility: "visible" });
        if (firstPosition) {
          if (!search.hidden) search.focus({ preventScroll: true });
          highlight(active);
        }
      });
    });
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }, { signal: session.signal, capture: true });
    document.addEventListener("pointerdown", (event) => {
      if (event.target instanceof Node && !panel.contains(event.target) && !trigger.contains(event.target)) close();
    }, { signal: session.signal, capture: true });
    document.addEventListener("focusin", (event) => {
      if (event.target instanceof Node && !panel.contains(event.target) && event.target !== trigger) close();
    }, { signal: session.signal });
  }

  function choose(index: number) {
    if (!available.includes(index)) return;
    const changed = source.selectedIndex !== index;
    close(true);
    if (changed || source.hasAttribute("data-select-reselect")) {
      source.selectedIndex = index;
      source.dispatchEvent(new Event("input", { bubbles: true }));
      source.dispatchEvent(new Event("change", { bubbles: true }));
    }
    sync();
  }

  function keydown(event: KeyboardEvent) {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    const searching = event.target === search;
    if (key === "Tab" && openListeners) {
      close(searching);
      return;
    }
    if (key === "ArrowDown" || key === "ArrowUp" || ((!searching || !search.value) && (key === "Home" || key === "End"))) {
      if (!openListeners) {
        show(key === "ArrowUp");
        if (key === "Home") highlight(available[0] ?? -1);
        if (key === "End") highlight(available.at(-1) ?? -1);
      } else {
        const index = available.indexOf(active);
        const next = key === "Home" ? 0 : key === "End" ? available.length - 1 :
          key === "ArrowDown" ? Math.min(index + 1, available.length - 1) : Math.max(0, index - 1);
        highlight(available[next] ?? -1);
      }
    } else if (key === "Enter" || (key === " " && !searching)) {
      if (openListeners) choose(active);
      else show();
    } else if (key.length === 1 && !searching) {
      if (!openListeners) show();
      if (!search.hidden) {
        search.value += key;
        filter();
      } else {
        const now = performance.now();
        typed = now - typedAt < 600 ? typed + normalize(key) : normalize(key);
        typedAt = now;
        const match = matchSelectOption(available.map((index) => options[index].label), available.indexOf(active), typed);
        if (match >= 0) highlight(available[match]);
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  trigger.addEventListener("click", () => openListeners ? close(true) : show(), { signal });
  trigger.addEventListener("keydown", keydown, { signal });
  search.addEventListener("keydown", keydown, { signal });
  search.addEventListener("input", filter, { signal });
  list.addEventListener("mousedown", (event) => event.preventDefault(), { signal });
  function rowIndex(event: Event) {
    return event.target instanceof Element ? Number(event.target.closest<HTMLElement>("[data-index]")?.dataset.index) : -1;
  }
  list.addEventListener("click", (event) => choose(rowIndex(event)), { signal });
  list.addEventListener("pointermove", (event) => {
    const index = rowIndex(event);
    if (event.pointerType !== "touch" && index !== active) highlight(available.includes(index) ? index : -1, false);
  }, { signal });
  source.addEventListener("change", sync, { signal });
  source.addEventListener("invalid", (event) => {
    event.preventDefault();
    error.textContent = source.validationMessage;
    error.hidden = false;
    setAttribute("aria-describedby", [source.getAttribute("aria-describedby"), error.id].filter(Boolean).join(" "));
    trigger.setAttribute("aria-invalid", "true");
    const first = source.form && Array.from(source.form.elements).find((element) => element.matches(":invalid") && !element.matches("fieldset"));
    if (!first || first === source) trigger.focus();
  }, { signal });
  source.form?.addEventListener("reset", (event) => queueMicrotask(() => {
    if (event.defaultPrevented) return;
    close();
    clearError();
    sync();
  }), { signal });
  if (source.form) window.addEventListener("pageshow", sync, { signal });
  const observer = new MutationObserver((records) => {
    if (openListeners && records.some((record) => record.target !== source || record.type === "childList")) renderOptions();
    sync();
  });
  observer.observe(source, { attributes: true, childList: true, characterData: true, subtree: true,
    attributeFilter: ["disabled", "required", "selected", "value", "label", "data-select-testid", "aria-label", "aria-labelledby", "aria-describedby", "aria-busy", "aria-keyshortcuts", "title", "data-active", "data-select-size", "data-select-variant", "data-select-class", "data-placeholder"] });
  // Keep native form state, but expose only the interactive trigger to assistive technology.
  if (testId) source.removeAttribute("data-testid");
  sync();
  if (wasFocused) trigger.focus();

  return {
    sync,
    destroy() {
      close();
      clearTimeout(removePanel);
      observer.disconnect();
      listeners.abort();
      panel.remove();
      trigger.remove();
      error.remove();
      source.classList.remove("single-select-source");
      if (original.id) source.id = original.id;
      for (const label of implicitLabels) label.removeAttribute("for");
      if (testId) source.dataset.testid = testId;
      for (const [attr, value] of [["tabindex", original.tabIndex], ["aria-hidden", original.hidden]] as const) {
        if (value === null) source.removeAttribute(attr);
        else source.setAttribute(attr, value);
      }
    },
  };
}
