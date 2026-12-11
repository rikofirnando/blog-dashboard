import { fingerprint } from "./public-visitor.js";

const form = document.querySelector("[data-public-submission]");
const kind = form.dataset.publicSubmission;
const counter = form.querySelector("[data-submission-counter]");
const success = form.querySelector("[data-submission-success]");
const loading = form.querySelector("[data-submission-loading]");
const idle = form.querySelectorAll("[data-submission-idle]");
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
const slots = [...form.querySelectorAll('input[name="positions"]')];
const summary = form.querySelector("[data-slots-summary]");
const empty = form.querySelector("[data-slots-empty]");

function updateSlots() {
  if (!summary || !empty) return;
  const chosen = slots.filter((slot) => slot.checked);
  empty.hidden = chosen.length > 0;
  summary.replaceChildren(...chosen.map((slot) => {
    const card = slot.nextElementSibling;
    const item = document.createElement("li");
    item.className = "flex flex-wrap items-center gap-2";
    item.append(card.dataset.placementLabel, card.querySelector(".public-slot-sizes").cloneNode(true));
    return item;
  }));
  refreshButton();
}

slots.forEach((slot) => slot.addEventListener("change", updateSlots));
for (const [selector, checked] of [["[data-slots-all]", true], ["[data-slots-reset]", false]]) {
  form.querySelector(selector)?.addEventListener("click", () => {
    slots.forEach((slot) => { slot.checked = checked; });
    updateSlots();
  });
}

function countCharacters() {
  counter.textContent = form.elements.body.value.length + " / " + form.elements.body.maxLength;
}
form.elements.body.addEventListener("input", countCharacters);
countCharacters();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && Number.isFinite(saved.until)) retry = saved;
} catch {}

function refreshButton() {
  clearTimeout(countdown);
  const wait = Math.ceil((retry.until - Date.now()) / 1000);
  loading.hidden = !sending;
  idle.forEach((item) => { item.hidden = sending; });
  button.disabled = sending || !challenge || wait > 0 || Date.now() < readyAt || (kind === "ad_request" && !slots.some((slot) => slot.checked));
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
  success.hidden = true;
  delete status.dataset.error;
  refreshButton();
  try {
    if (Date.now() - Number(challenge.split(".")[0]) > 29 * 60_000) {
      await prepare();
      status.textContent = en ? "Please submit again in 3 seconds." : "Silakan kirim kembali dalam 3 detik.";
      return;
    }
    const formData = new FormData(form);
    const body = { ...Object.fromEntries(formData), kind, fingerprint: device, challenge, proof: await solve(challenge) };
    if (kind === "ad_request") body.positions = formData.getAll("positions");
    const response = await fetch("/api/public/submissions", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const result = await response.json();
    if (response.status === 429) rememberWait(result.retryAfter ?? 30, result.error === "DAILY_LIMIT");
    else if (response.ok) {
      form.reset();
      updateSlots();
      countCharacters();
      rememberWait(result.retryAfter ?? 30, result.daily === true);
      success.hidden = false;
    } else if (["COMMENT_CHALLENGE_EXPIRED", "CHALLENGE_USED"].includes(result.error)) {
      status.textContent = en ? "Please submit again in 3 seconds." : "Silakan kirim kembali dalam 3 detik.";
    } else { status.dataset.error = ""; status.textContent = generalError; }
    await prepare();
  } catch {
    status.dataset.error = "";
    status.textContent = generalError;
  } finally {
    sending = false;
    refreshButton();
  }
});

prepare().catch(() => {
  status.textContent = en ? "Reload the page to enable submission." : "Muat ulang halaman untuk mengaktifkan pengiriman.";
});
