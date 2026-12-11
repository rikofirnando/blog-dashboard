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

let timer;
export function publicToast(message) {
  const toast = document.querySelector("[data-public-toast]");
  if (!toast) return;
  clearTimeout(timer);
  toast.textContent = message;
  timer = setTimeout(() => { toast.textContent = ""; }, 2000);
}
