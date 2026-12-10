import { fingerprint } from "./public-visitor.js";

const form = document.querySelector("[data-public-submission]");
const kind = form.dataset.publicSubmission;
const size = form.querySelector("[data-slot-size]");
const status = form.querySelector("[data-submission-status]");
const button = form.querySelector("button[type=submit]");
const en = form.closest("[lang]").lang === "en";
const storageKey = "riko-submission-retry";
const generalError = en ? "Check your entries and try again." : "Periksa isian lalu coba kembali.";
let device;
let challenge;
let readyAt = 0;
let retry = { until: 0, daily: false };
let sending = false;
let countdown;

function changeSlot() {
  if (size) size.textContent = form.elements.category.selectedOptions[0].dataset.bannerSize;
}
form.elements.category.addEventListener("change", changeSlot);
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && Number.isFinite(saved.until)) retry = saved;
} catch {}

function refreshButton() {
  clearTimeout(countdown);
  const wait = Math.ceil((retry.until - Date.now()) / 1000);
  button.disabled = sending || !challenge || wait > 0 || Date.now() < readyAt;
  if (wait > 0) {
    status.textContent = retry.daily
      ? (en ? "You have reached the daily limit of 3 submissions. Try again tomorrow." : "Anda telah mencapai batas maksimal 3x pengiriman hari ini. Silakan coba lagi besok.")
      : (en ? `Wait ${wait} seconds before submitting again.` : `Harap tunggu ${wait} detik lagi sebelum mengirim kembali.`);
    countdown = setTimeout(refreshButton, 1000);
  } else if (retry.until) {
    retry = { until: 0, daily: false };
    status.textContent = "";
  } else if (Date.now() < readyAt) {
    countdown = setTimeout(refreshButton, readyAt - Date.now());
  }
}

function rememberWait(seconds, daily = false) {
  retry = { until: Date.now() + seconds * 1000, daily };
  try { localStorage.setItem(storageKey, JSON.stringify(retry)); } catch {}
}

async function prepare() {
  device ??= await fingerprint();
  const query = new URLSearchParams({ kind, fingerprint: device });
  const response = await fetch("/api/public/submissions?" + query);
  if (!response.ok) throw new Error();
  ({ challenge } = await response.json());
  readyAt = Date.now() + 3000;
  refreshButton();
}

async function solve(token) {
  const encoder = new TextEncoder();
  for (let nonce = 0; nonce < 1_000_000; nonce++) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(token + ":" + nonce)));
    if (hash[0] === 0 && hash[1] < 16) return String(nonce);
  }
  throw new Error();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  sending = true;
  refreshButton();
  try {
    if (Date.now() - Number(challenge.split(".")[0]) > 29 * 60_000) {
      await prepare();
      status.textContent = en ? "Please submit again in 3 seconds." : "Silakan kirim kembali dalam 3 detik.";
      return;
    }
    const body = { ...Object.fromEntries(new FormData(form)), kind, fingerprint: device, challenge, proof: await solve(challenge) };
    const response = await fetch("/api/public/submissions", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const result = await response.json();
    if (response.status === 429) rememberWait(result.retryAfter ?? 30, result.error === "DAILY_LIMIT");
    else if (response.ok) {
      form.reset();
      changeSlot();
      rememberWait(result.retryAfter ?? 30, result.daily === true);
      const success = document.createElement("p");
      success.setAttribute("role", "status");
      success.className = "text-sm font-semibold text-accent";
      success.textContent = en ? "Thank you. We received your submission." : "Terima kasih. Kiriman Anda sudah diterima.";
      form.querySelector("[data-submission-success]")?.remove();
      success.dataset.submissionSuccess = "";
      form.prepend(success);
    } else if (["COMMENT_CHALLENGE_EXPIRED", "CHALLENGE_USED"].includes(result.error)) {
      status.textContent = en ? "Please submit again in 3 seconds." : "Silakan kirim kembali dalam 3 detik.";
    } else status.textContent = generalError;
    await prepare();
  } catch {
    status.textContent = generalError;
  } finally {
    sending = false;
    refreshButton();
  }
});

prepare().catch(() => {
  status.textContent = en ? "Reload the page to enable submission." : "Muat ulang halaman untuk mengaktifkan pengiriman.";
});
