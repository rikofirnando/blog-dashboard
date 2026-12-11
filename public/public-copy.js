export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const active = document.activeElement;
    const field = document.createElement("textarea");
    field.value = value;
    field.readOnly = true;
    field.className = "public-clipboard-field";
    (active?.closest("dialog[open]") ?? document.body).append(field);
    field.select();
    try {
      if (!document.execCommand("copy")) throw new Error();
    } finally {
      field.remove();
      active?.focus({ preventScroll: true });
    }
  }
}

const toastTimer = Symbol.for("riko-blog.public-toast");
export function publicToast(message) {
  const toast = document.querySelector("[data-public-toast]");
  if (!toast) return;
  clearTimeout(toast[toastTimer]);
  toast.textContent = message;
  toast[toastTimer] = setTimeout(() => { toast.textContent = ""; }, 2000);
}
