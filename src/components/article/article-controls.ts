import { copyText, publicToast } from "../../../public/public-copy.js";
import { needsYouTubeThumbnailFallback } from "../../lib/embeds";

class ArticleYouTube extends HTMLElement {
  #listeners?: AbortController;

  connectedCallback() {
    const button = this.querySelector("button");
    const image = button?.querySelector("img");
    const src = this.dataset.player;
    if (!button || !image || !src) return;
    this.#listeners = new AbortController();
    const { signal } = this.#listeners;

    const checkThumbnail = (failed: boolean) => {
      if (!needsYouTubeThumbnailFallback(image.naturalWidth, failed)) return;
      if (image.src.endsWith("/maxresdefault.jpg")) {
        image.src = image.src.replace(/maxresdefault\.jpg$/, "hqdefault.jpg");
      } else {
        image.hidden = true;
      }
    };

    image.addEventListener("load", () => checkThumbnail(false), { signal });
    image.addEventListener("error", () => checkThumbnail(true), { signal });
    if (image.complete) checkThumbnail(image.naturalWidth === 0);

    button.addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = src;
      frame.title = this.dataset.title ?? "YouTube";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.dataset.testid = "youtube-iframe";
      button.replaceWith(frame);
      frame.focus({ preventScroll: true });
      this.#listeners?.abort();
    }, { signal, once: true });
  }

  disconnectedCallback() {
    this.#listeners?.abort();
  }
}

customElements.define("article-youtube", ArticleYouTube);

document.addEventListener("click", async (event) => {
  const button = event.target instanceof Element && event.target.closest("[data-heading-copy]");
  if (!button) return;
  const heading = button?.closest<HTMLElement>("h2[id], h3[id]");
  if (!heading) return;
  const address = new URL(location.href);
  address.hash = encodeURIComponent(heading.id);
  const en = heading.closest<HTMLElement>("[data-article-presentation]")?.dataset.uiLanguage === "en";
  try {
    await copyText(address.href);
    publicToast(en ? "Link copied" : "Tautan disalin");
  } catch {
    history.replaceState(null, "", address.hash);
    publicToast(en ? "Copy the link from the address bar" : "Salin tautan dari bilah alamat");
  }
});
