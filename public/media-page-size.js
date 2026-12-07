(() => {
  const path = "/code-tools/pdf/";
  let library;
  const paperSizes = [
    ["A4", 595.28, 841.89], ["Letter", 612, 792], ["F4", 595.28, 935.43], ["F4", 612, 936],
  ];

  class MediaPageSize extends HTMLElement {
    #observer;
    #task;
    #generation = 0;

    connectedCallback() {
      this.#observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        this.#observer.disconnect();
        void this.#read(++this.#generation);
      }, { rootMargin: "160px" });
      this.#observer.observe(this.closest("tr") ?? this);
    }

    disconnectedCallback() {
      this.#generation++;
      this.#observer?.disconnect();
      void this.#task?.destroy().catch(() => {});
      this.#task = undefined;
    }

    async #read(generation) {
      try {
        const url = new URL(this.dataset.url, location.origin);
        if (url.origin !== location.origin || !url.pathname.startsWith("/uploads/")) return;
        library ??= import(path + "pdf.mjs");
        const pdfjs = await library;
        if (generation !== this.#generation) return;
        pdfjs.GlobalWorkerOptions.workerSrc = path + "pdf.worker.mjs";
        const task = pdfjs.getDocument({ url: url.href, enableXfa: false, disableAutoFetch: true, disableStream: true });
        this.#task = task;
        const pdf = await task.promise;
        const page = await pdf.getPage(1);
        if (generation !== this.#generation) return;
        const { width, height } = page.getViewport({ scale: 1 });
        const paper = paperSizes.find(([, short, long]) =>
          Math.abs(Math.min(width, height) - short) < 5 && Math.abs(Math.max(width, height) - long) < 5)?.[0];
        this.textContent = [paper, pdf.numPages + " halaman"].filter(Boolean).join(" · ");
      } catch {
        if (generation === this.#generation) this.textContent = "—";
      } finally {
        if (generation === this.#generation) {
          void this.#task?.destroy().catch(() => {});
          this.#task = undefined;
        }
      }
    }
  }

  if (!customElements.get("media-page-size")) customElements.define("media-page-size", MediaPageSize);
})();
