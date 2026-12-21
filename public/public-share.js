import { copyText, publicToast } from "./public-copy.js";

const button = document.querySelector("[data-share-quick-copy]");
if (button) {
  const en = document.documentElement.lang === "en";
  const label = button.querySelector("span");
  const original = label.textContent;
  let timer;
  button.addEventListener("click", async () => {
    try {
      await copyText(button.dataset.shareQuickCopy);
      clearTimeout(timer);
      label.textContent = en ? "Copied ✓" : "Tersalin ✓";
      button.dataset.copied = "";
      publicToast(label.textContent);
      timer = setTimeout(() => {
        label.textContent = original;
        delete button.dataset.copied;
      }, 2000);
    } catch {
      publicToast(en ? "Copy the URL from your address bar." : "Salin URL dari bilah alamat.");
    }
  });
}
