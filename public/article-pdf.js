const libraryPath = "/code-tools/pdf/";
let library;

function pdfButton(label, text, click) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pdf-button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.textContent = text;
  button.addEventListener("click", click);
  return button;
}

class ArticlePdf extends HTMLElement {
  static observedAttributes = ["data-pdf-zoom"];
  #viewport;
  #status;
  #readout;
  #fitButton;
  #minus;
  #plus;
  #zoom = 100;
  #fit = true;
  #naturalWidth = 0;
  #pageReadout;
  #pageList = [];
  #link;
  #loading;
  #documentPdf;
  #entryObserver;
  #pageObserver;
  #resizeObserver;
  #pages = new Map();
  #en = false;

  connectedCallback() {
    const link = this.#link ?? this.querySelector("a");
    if (!link) return;
    const url = new URL(link.href);
    if (!(url.origin === location.origin && url.pathname.startsWith("/uploads/") && url.pathname.endsWith(".pdf")) &&
      !(url.protocol === "https:" && !url.username && !url.password)) return;
    this.#link = link;
    this.dataset.pdfSource = url.href;
    this.#en = this.closest("[lang]")?.lang === "en";
    this.#zoom = Number(this.dataset.pdfZoom) || 100;
    this.#fit = !this.dataset.pdfZoom;
    const text = (id, en) => this.#en ? en : id;
    const frame = document.createElement("div");
    const toolbar = document.createElement("div");
    toolbar.className = "pdf-toolbar";
    link.textContent = text("Buka PDF", "Open PDF");

    const viewport = document.createElement("div");
    viewport.className = "pdf-viewport";
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-label", text("Pembaca dokumen PDF", "PDF document reader"));
    this.#viewport = viewport;
    this.#pageReadout = document.createElement("span");
    this.#pageReadout.className = "pdf-page-count";
    toolbar.append(this.#pageReadout);
    viewport.addEventListener("scroll", () => this.#reflectPage(), { passive: true });
    const status = document.createElement("div");
    status.className = "pdf-status";
    status.setAttribute("role", "status");
    status.textContent = text("Memuat dokumen PDF…", "Loading PDF…");
    this.#status = status;
    viewport.append(status);
    frame.append(toolbar, viewport);
    this.replaceChildren(frame);
    if (!this.hasAttribute("data-editing")) {
      this.#fitButton = pdfButton(text("Sesuaikan lebar", "Fit Width"), "Fit Width", () => this.#setZoom(100, true));
      this.#minus = pdfButton(text("Perkecil PDF", "Zoom out"), "−", () => this.#setZoom(this.#zoom - 25));
      this.#plus = pdfButton(text("Perbesar PDF", "Zoom in"), "+", () => this.#setZoom(this.#zoom + 25));
      const reset = pdfButton(text("Kembalikan zoom ke 100%", "Reset zoom to 100%"), "", () => this.#setZoom(100));
      reset.classList.add("pdf-zoom");
      this.#readout = document.createElement("output");
      reset.append(this.#readout);
      const controls = document.createElement("div");
      controls.className = "pdf-controls";
      const open = pdfButton(text("Tampilan lebar", "Full screen"), "⛶", () => {
        const position = viewport.scrollTop;
        this.style.minHeight = this.offsetHeight + "px";
        dialog.append(frame);
        dialog.showModal();
        viewport.scrollTop = position;
        this.#setZoom(this.#zoom, this.#fit);
        close.focus();
      });
      const close = pdfButton(text("Perkecil tampilan lebar", "Exit full screen"), "×", () => dialog.close());
      const dialog = document.createElement("dialog");
      dialog.className = "article-dialog article-pdf-dialog";
      dialog.setAttribute("aria-label", text("Tampilan lebar PDF", "Full-screen PDF reader"));
      dialog.addEventListener("close", () => {
        const position = viewport.scrollTop;
        dialog.before(frame);
        this.style.removeProperty("min-height");
        viewport.scrollTop = position;
        this.#setZoom(this.#zoom, this.#fit);
        open.focus({ preventScroll: true });
      });
      controls.append(this.#minus, reset, this.#plus, this.#fitButton, open);
      if (this.hasAttribute("data-media-viewer")) {
        const dismiss = pdfButton(text("Tutup penampil dokumen", "Close document viewer"), "×", () =>
          this.dispatchEvent(new Event("pdf-close")));
        dismiss.classList.add("pdf-dismiss");
        controls.append(dismiss);
      }
      toolbar.append(controls);
      dialog.append(close);
      this.append(dialog);
    }
    this.#setZoom(this.#zoom, this.#fit);
    this.#entryObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      this.#entryObserver.disconnect();
      void this.#load(url, viewport);
    }, { rootMargin: "250px" });
    this.#entryObserver.observe(this);
  }

  attributeChangedCallback(_attribute, _previous, value) {
    if (this.#viewport) this.#setZoom(Number(value) || 100);
  }

  disconnectedCallback() {
    this.#entryObserver?.disconnect();
    this.#pageObserver?.disconnect();
    this.#resizeObserver?.disconnect();
    for (const state of this.#pages.values()) state.task?.cancel();
    this.#pages.clear();
    this.#pageList = [];
    this.#naturalWidth = 0;
    void this.#loading?.destroy().catch(() => {});
    this.#loading = undefined;
    this.#documentPdf = undefined;
    this.#viewport = undefined;
  }

  async #load(url, viewport) {
    try {
      library ??= import(libraryPath + "pdf.mjs");
      const pdfjs = await library;
      if (this.#viewport !== viewport) return;
      pdfjs.GlobalWorkerOptions.workerSrc = libraryPath + "pdf.worker.mjs";
      const task = pdfjs.getDocument({
        url: url.href, cMapUrl: libraryPath + "cmaps/", standardFontDataUrl: libraryPath + "standard_fonts/",
        iccUrl: libraryPath + "iccs/", wasmUrl: libraryPath + "wasm/", useWasm: false, enableXfa: false,
      });
      this.#loading = task;
      const documentPdf = await task.promise;
      const firstPage = await documentPdf.getPage(1);
      if (this.#viewport !== viewport) return;
      this.#documentPdf = documentPdf;
      const first = firstPage.getViewport({ scale: 1 });
      this.#naturalWidth = first.width * 4 / 3;
      this.#updateWidth();
      const pages = document.createDocumentFragment();
      for (let number = 1; number <= documentPdf.numPages; number++) {
        const surface = document.createElement("div");
        surface.className = "pdf-page";
        surface.style.aspectRatio = first.width + " / " + first.height;
        surface.setAttribute("role", "img");
        surface.setAttribute("aria-label", (this.#en ? "Page " : "Halaman ") + number);
        this.#pageList.push(surface);
        this.#pages.set(surface, { number, width: 0, visible: false, task: undefined });
        pages.append(surface);
      }
      viewport.replaceChildren(pages);
      this.#reflectPage();
      this.#pageObserver = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          const state = this.#pages.get(target);
          if (!state) continue;
          state.visible = isIntersecting;
          if (isIntersecting) {
            void this.#paint(documentPdf, target, state);
          } else {
            state.task?.cancel();
            state.request = undefined;
            state.width = 0;
            target.replaceChildren();
          }
        }
      }, { root: viewport, rootMargin: "240px" });
      for (const page of this.#pages.keys()) this.#pageObserver.observe(page);
      this.#resizeObserver = new ResizeObserver(() => {
        this.#updateWidth();
        this.#paintVisible();
      });
      this.#resizeObserver.observe(viewport);
    } catch {
      if (this.#viewport !== viewport) return;
      this.#status.textContent = this.#en ? "Preview unavailable. " : "Pratinjau tidak tersedia. ";
      this.#status.append(this.#link);
    }
  }

  #paintVisible() {
    if (!this.#documentPdf) return;
    for (const [page, state] of this.#pages) {
      if (state.visible) void this.#paint(this.#documentPdf, page, state);
    }
  }

  async #paint(pdf, target, state) {
    const width = target.clientWidth;
    if (!width || state.width === width) return;
    state.width = width;
    const request = Symbol();
    state.request = request;
    state.task?.cancel();
    try {
      const page = await pdf.getPage(state.number);
      if (state.request !== request || !target.isConnected) return;
      const original = page.getViewport({ scale: 1 });
      target.style.aspectRatio = original.width + " / " + original.height;
      const scale = Math.min(width / original.width * Math.min(2, devicePixelRatio || 1),
        4096 / Math.max(original.width, original.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      canvas.setAttribute("aria-hidden", "true");
      const task = page.render({ canvas, viewport });
      state.task = task;
      await task.promise;
      if (state.task === task && state.visible) target.replaceChildren(canvas);
    } catch (error) {
      if (error?.name === "RenderingCancelledException" || state.request !== request || !target.isConnected) return;
      const link = this.#link.cloneNode(true);
      target.textContent = this.#en ? "Page unavailable. " : "Halaman tidak tersedia. ";
      target.append(link);
    }
  }

  #reflectPage() {
    const pages = this.#pageList;
    if (!pages.length) return;
    const edge = this.#viewport.scrollTop + Math.min(100, this.#viewport.clientHeight / 3);
    let low = 0;
    let high = pages.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (pages[middle].offsetTop + pages[middle].offsetHeight <= edge) low = middle + 1;
      else high = middle;
    }
    this.#pageReadout.textContent = (this.#en ? "Page " : "Halaman ") + (low + 1) + " / " + pages.length;
  }

  #updateWidth() {
    const viewport = this.#viewport;
    const available = Math.max(1, viewport.clientWidth - 32);
    const width = this.#fit ? available : (this.#naturalWidth || available) * this.#zoom / 100;
    viewport.style.setProperty("--pdf-page-width", width + "px");
  }

  #setZoom(zoom, fit = false) {
    this.#fit = fit;
    this.#zoom = Math.min(200, Math.max(50, zoom));
    if (this.#readout) {
      this.#fitButton.setAttribute("aria-pressed", String(this.#fit));
      this.#readout.textContent = this.#zoom + "%";
      this.#minus.disabled = this.#zoom <= 50;
      this.#plus.disabled = this.#zoom >= 200;
    }
    const viewport = this.#viewport;
    const anchor = Array.from(this.#pages.keys()).find((page) => page.offsetTop + page.offsetHeight > viewport.scrollTop);
    const fraction = anchor && (viewport.scrollTop - anchor.offsetTop) / Math.max(anchor.offsetHeight, 1);
    this.#updateWidth();
    if (anchor) viewport.scrollTop = anchor.offsetTop + fraction * anchor.offsetHeight;
    this.#paintVisible();
    this.#reflectPage();
  }
}

if (!customElements.get("article-pdf")) customElements.define("article-pdf", ArticlePdf);
