import { copyText, publicToast } from "./public-copy.js";

(() => {
  const dialog = document.querySelector("[data-article-share]");
  if (!dialog) return;
  const en = document.documentElement.lang === "en";
  const { title, url } = dialog.dataset;
  const options = dialog.querySelector("[data-share-options]");
  const heading = dialog.querySelector("[data-share-heading]");
  const feedback = dialog.querySelector("[data-share-feedback]");
  const manual = dialog.querySelector("[data-share-manual]");
  const fallback = dialog.querySelector("[data-share-fallback]");
  const story = dialog.querySelector("[data-story]");
  const preview = dialog.querySelector("[data-story-preview]");
  const download = dialog.querySelector("[data-story-download]");
  const shareImage = dialog.querySelector("[data-story-share]");
  const native = dialog.querySelector("[data-share-native]");
  let session = 0;
  let image;
  let imageTheme;

  async function copy(value = url, refocus = true) {
    const current = session;
    try {
      await copyText(value);
      if (current !== session) return;
      fallback.hidden = true;
      feedback.textContent = en ? "Copied" : "Disalin";
    } catch {
      if (current !== session) return;
      fallback.hidden = false;
      fallback.value = value;
      if (refocus) fallback.select();
      feedback.textContent = en ? "Select and copy the text." : "Pilih dan salin teks.";
    }
  }

  function storyImage() {
    const ctx = preview.getContext("2d");
    const theme = getComputedStyle(dialog);
    const color = (name) => theme.getPropertyValue("--color-" + name).trim();
    ctx.fillStyle = color("paper");
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.fillStyle = color("card");
    ctx.fillRect(72, 240, 936, 1440);
    ctx.fillStyle = color("accent");
    ctx.fillRect(144, 410, 80, 8);
    ctx.font = "600 40px system-ui";
    ctx.fillText("Learn with Riko", 144, 378);
    ctx.fillStyle = color("ink");
    const glyphs = Array.from(title);
    let size = 86;
    let lines;
    for (; size >= 38; size -= 4) {
      ctx.font = "700 " + size + "px system-ui";
      lines = [""];
      for (const glyph of glyphs) {
        const index = lines.length - 1;
        if (ctx.measureText(lines[index] + glyph).width > 792) {
          const space = lines[index].lastIndexOf(" ");
          if (space > 0 && glyph !== " ") {
            lines.push(lines[index].slice(space + 1) + glyph);
            lines[index] = lines[index].slice(0, space);
          } else {
            lines.push(glyph.trimStart());
          }
        } else {
          lines[index] += glyph;
        }
      }
      if (lines.length * size * 1.23 < 940) break;
    }
    lines.forEach((line, index) => ctx.fillText(line, 144, 550 + index * size * 1.23, 792));
    ctx.fillStyle = color("muted");
    ctx.font = "500 38px system-ui";
    ctx.fillText(new URL(url).hostname, 144, 1535, 792);
  }

  document.querySelectorAll("[data-share-platform]").forEach((trigger) => trigger.addEventListener("click", () => {
    session++;
    const selected = dialog.querySelector('[data-post-platform="' + trigger.dataset.sharePlatform + '"]');
    dialog.querySelectorAll("[data-post-platform]").forEach((link) => { link.hidden = link !== selected; });
    manual.hidden = !selected.hasAttribute("data-manual");
    heading.textContent = selected.dataset.platformLabel;
    feedback.textContent = "";
    fallback.hidden = true;
    story.hidden = true;
    options.hidden = false;
    dialog.showModal();
  }));

  document.querySelectorAll("[data-share-quick-copy]").forEach((trigger) => trigger.addEventListener("click", async () => {
    try {
      await copyText(url);
      publicToast(en ? "Link copied" : "Tautan disalin");
    } catch {
      publicToast(en ? "Copy the link from the address bar" : "Salin tautan dari bilah alamat");
    }
  }));

  dialog.querySelectorAll("[data-manual]").forEach((link) => link.addEventListener("click", () => void copy(title + "\n" + url, false)));
  dialog.querySelector("[data-share-copy]").addEventListener("click", () => void copy());
  if (navigator.share) {
    native.hidden = false;
    native.addEventListener("click", () => navigator.share({ title, url }).catch(() => {}));
  }
  dialog.querySelector("[data-story-open]").addEventListener("click", () => {
    const current = session;
    const theme = getComputedStyle(dialog).getPropertyValue("--color-paper");
    options.hidden = true;
    story.hidden = false;
    void copy();
    if (imageTheme !== theme || !image) {
      imageTheme = theme;
      storyImage();
      download.href = preview.toDataURL("image/png");
      image = new Promise((resolve) => preview.toBlob((blob) =>
        resolve(blob ? new File([blob], "blog-story.png", { type: "image/png" }) : null), "image/png"));
    }
    shareImage.hidden = true;
    void image.then((file) => {
      if (current !== session || !dialog.open || !file || !navigator.canShare?.({ files: [file] })) return;
      shareImage.hidden = false;
      shareImage.onclick = () => navigator.share({ files: [file], title, url }).catch(() => {});
    });
    download.focus();
  });
})();
