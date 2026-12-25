(() => {
  const section = document.querySelector("[data-comments]");
  if (!section) return;
  const en = section.closest("[lang]")?.lang === "en";
  const locale = en ? "en-GB" : "id-ID";
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const dates = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });
  const form = section.querySelector("[data-comment-form]");
  const home = section.querySelector("[data-comment-form-home]");
  const output = section.querySelector("[data-comment-list]");
  const feedback = form?.querySelector("[data-comment-status]");
  const commentCount = section.querySelector("[data-comment-count]");
  const numbers = new Intl.NumberFormat(locale);
  const result = section.querySelector("[data-comment-result]");
  const open = section.querySelector("[data-comment-open]");
  const post = section.dataset.comments;
  const endpoint = "/api/public/comments";
  const sitekey = section.dataset.sitekey;
  const action = "min-h-8 rounded-md px-2 text-sm font-semibold text-accent hover:bg-[var(--color-hover)] focus-visible:outline-focus";
  let parentId = null;
  let invoker;
  let challenge;
  let challengeAt;
  let cooldown = 30;
  let maxDepth = 0;
  let antiBot = true;
  const cooldownKey = "riko-comment-retry";
  let retryAt = 0;
  try { retryAt = Number(sessionStorage.getItem(cooldownKey)) || 0; } catch {}

  let widget;
  let widgetScript;
  let token = "";
  const copy = en ? {
    empty: "No comments yet.", error: "Comments could not be loaded.", reply: "Reply", replying: "Reply to ",
    like: "Like", author: "Author", anonymous: "Anonymous", quick: "Reply to a comment...",
    verification: "Complete verification before sending.", unavailable: "Verification is unavailable.",
    approved: "Your comment is published.", pending: "Your comment is awaiting approval.",
    rejected: "The content filter declined your comment. Please review it before sending again.",
    length: "Check the comment length.", name: "Enter your name.", email: "Enter a valid email address.",
    duplicate: "This comment has already been posted.", closed: "Comments are closed.", limited: "Submission limit reached. Try again later.",
    early: "Wait at least 3 seconds after opening the form.", expired: "Verification was renewed. Try sending again.",
    checking: "Verifying…", failed: "Comment could not be sent.", likeError: "Could not update the reaction.",
  } : {
    empty: "Belum ada komentar.", error: "Komentar belum dapat dimuat.", reply: "Balas", replying: "Balas kepada ",
    like: "Suka", author: "Penulis", anonymous: "Anonim", quick: "Balas komentar...",
    verification: "Selesaikan verifikasi sebelum mengirim.", unavailable: "Verifikasi tidak tersedia.",
    approved: "Komentar Anda sudah ditampilkan.", pending: "Komentar Anda menunggu persetujuan.",
    rejected: "Filter menolak komentar Anda. Periksa isinya sebelum mengirim kembali.",
    length: "Periksa panjang komentar.", name: "Isi nama Anda.", email: "Isi alamat email yang valid.",
    duplicate: "Komentar yang sama sudah pernah dikirim.", closed: "Komentar ditutup.", limited: "Batas kirim tercapai. Coba lagi nanti.",
    early: "Tunggu lebih dari 3 detik setelah membuka formulir.", expired: "Verifikasi diperbarui. Coba kirim kembali.",
    checking: "Memverifikasi…", failed: "Komentar belum dapat dikirim.", likeError: "Reaksi belum dapat diperbarui.",
  };

  function node(tag, text, style) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (style) element.className = style;
    return element;
  }

  function links(paragraph, body) {
    for (const [index, chunk] of body.split(/(https?:\/\/[^\s<]+)/gi).entries()) {
      if (index % 2 === 0) { paragraph.append(chunk); continue; }
      const url = URL.parse(chunk);
      if (!url || !["https:", "http:"].includes(url.protocol)) { paragraph.append(chunk); continue; }
      const anchor = node("a", chunk, "text-accent underline");
      anchor.href = url.href;
      anchor.rel = "ugc nofollow";
      paragraph.append(anchor);
    }
  }

  function displayName(comment) {
    return comment.anonymous ? copy.anonymous : comment.name;
  }

  function time(iso) {
    const date = new Date(iso);
    const seconds = Math.round((+date - Date.now()) / 1000);
    const units = [[86400, "day"], [3600, "hour"], [60, "minute"]];
    const [divisor, unit] = units.find(([size]) => Math.abs(seconds) >= size) ?? [1, "second"];
    const label = node("time", relative.format(Math.trunc(seconds / divisor), unit), "text-xs text-muted");
    label.dateTime = iso;
    label.title = dates.format(date);
    return label;
  }

  function likeButton(comment) {
    const like = node("button", "", action + " aria-pressed:bg-[var(--color-hover)]");
    like.type = "button";
    function update({ liked, likes }) {
      like.setAttribute("aria-pressed", String(liked));
      like.textContent = likes ? copy.like + " · " + likes : copy.like;
    }
    update(comment);
    like.addEventListener("click", async () => {
      like.disabled = true;
      result.textContent = "";
      try {
        const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ post, id: comment.id, liked: like.getAttribute("aria-pressed") !== "true" }) });
        if (!response.ok) throw new Error();
        update(await response.json());
      } catch { result.textContent = copy.likeError; }
      finally { like.disabled = false; }
    });
    return like;
  }

  function item(comment, children, parent, depth) {
    const entry = node("article", "", "comment-entry");
    const row = node("div", "", "comment-row flex items-start gap-2 pt-3");
    const name = displayName(comment);
    const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
    const avatar = node("span", initials, "comment-avatar");
    avatar.dataset.tone = (initials.codePointAt(0) || 0) % 3;
    avatar.setAttribute("aria-hidden", "true");
    const content = node("div", "", "min-w-0 flex-1");
    const bubble = node("div", "", "comment-bubble w-full max-w-full rounded-2xl border border-rule bg-card px-4 py-3");
    const heading = node("p", "", "flex flex-wrap items-baseline gap-x-2 break-words");
    const website = comment.website && URL.parse(comment.website);
    const linked = website && ["https:", "http:"].includes(website.protocol);
    const author = node(linked ? "a" : "span", name, "break-all text-sm font-semibold");
    if (linked) { author.href = website.href; author.rel = "ugc nofollow"; author.classList.add("text-accent", "underline"); }
    heading.append(author);
    if (comment.anonymous || comment.writer) heading.append(node("span", comment.writer ? copy.author : copy.anonymous, "public-count"));
    heading.append(time(comment.createdAt));
    const text = node("p", "", "mt-1 whitespace-pre-wrap break-words text-sm");
    if (parent) text.append(node("span", "@" + displayName(parent) + " ", "font-semibold text-accent"));
    links(text, comment.body);
    bubble.append(heading, text);
    const actions = node("div", "", "mt-0.5 flex flex-wrap gap-1");
    actions.append(likeButton(comment));
    const branches = node("div", "", "comment-branches");
    if (form && depth < maxDepth && !open.hidden) {
      const reply = node("button", copy.reply, action);
      reply.type = "button";
      reply.setAttribute("aria-controls", form.id);
      reply.setAttribute("aria-expanded", "false");
      reply.addEventListener("click", () => showForm(reply, branches, comment));
      actions.append(reply);
    }
    content.append(bubble, actions);
    row.append(avatar, content);
    for (const child of children.get(comment.id) ?? []) branches.append(item(child, children, comment, depth + 1));
    entry.append(row, branches);
    return entry;
  }

  async function refresh() {
    try {
      const response = await fetch(endpoint + "?" + new URLSearchParams({ post }));
      if (!response.ok) throw new Error();
      const { data, policy } = await response.json();
      if (form && policy) applyPolicy(policy);
      const children = new Map();
      for (const row of data) {
        if (!children.has(row.parentId)) children.set(row.parentId, []);
        children.get(row.parentId).push(row);
      }
      const roots = children.get(null) ?? [];
      commentCount.textContent = numbers.format(data.length);
      commentCount.hidden = false;
      if (form?.hidden && form.parentNode !== home) home.append(form);
      output.replaceChildren(...(roots.length ? roots.map((row) => item(row, children, null, 0)) : [node("p", copy.empty, "text-muted")]));
    } catch { output.replaceChildren(node("p", copy.error, "text-muted")); }
  }

  const counter = form?.querySelector("[data-comment-counter]");
  function countCharacters() {
    if (counter) counter.textContent = `${form.elements.body.value.length} / ${form.elements.body.maxLength}`;
  }

  function applyPolicy(policy) {
    cooldown = policy.cooldownSeconds;
    maxDepth = policy.maxDepth;
    antiBot = policy.antiBot;
    open.hidden = !policy.open;
    open.classList.toggle("!hidden", !policy.open);
    if (!policy.open) {
      form.hidden = form.inert = true;
      invoker?.setAttribute("aria-expanded", "false");
      return;
    }
    form.elements.email.required = policy.requireEmail;
    form.querySelector("[data-comment-email-label]").textContent = policy.requireEmail ? "Email" : (en ? "Email (optional)" : "Email (opsional)");
    form.elements.name.required = !policy.allowAnonymous;
    form.elements.anonymous.closest("label").hidden = !policy.allowAnonymous;
    form.elements.anonymous.closest("label").classList.toggle("!hidden", !policy.allowAnonymous);
    form.elements.anonymous.disabled = !policy.allowAnonymous;
    form.elements.body.minLength = policy.minLength;
    form.elements.body.maxLength = policy.maxLength;
    countCharacters();
  }

  const initial = refresh();
  if (!form) return;
  const submit = form.querySelector('[type="submit"]');
  const cancel = form.querySelector("[data-comment-cancel]");

  function requestChallenge() {
    challengeAt = 0;
    challenge = initial.then(async () => {
      const response = await fetch(endpoint + "?" + new URLSearchParams({ post, challenge: "1" }));
      if (!response.ok) throw new Error();
      const data = await response.json();
      challengeAt = performance.now();
      applyPolicy(data);
      if (!data.open) { feedback.textContent = copy.closed; result.textContent = copy.closed; return null; }
      return data.challenge;
    }).catch(() => {
      feedback.textContent = copy.unavailable;
      return null;
    });
  }

  function removeWidget() {
    if (widget !== undefined) window.turnstile.remove(widget);
    token = "";
    widget = undefined;
  }

  function startWidget() {
    if (!antiBot || !sitekey || widget !== undefined) return;
    widgetScript ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onerror = () => { script.remove(); reject(new Error()); };
      script.onload = () => window.turnstile.ready(resolve);
      document.head.append(script);
    });
    widgetScript.then(() => {
      if (form.hidden || widget !== undefined) return;
      widget = window.turnstile.render(form.querySelector("[data-turnstile]"), {
        sitekey, action: "comment", language: en ? "en" : "id", size: "flexible",
        theme: getComputedStyle(document.documentElement).colorScheme === "dark" ? "dark" : "light",
        callback: (value) => {
          token = value;
          if (feedback.textContent === copy.verification) feedback.textContent = "";
        },
        "expired-callback": () => { token = ""; },
      });
    }).catch(() => { widgetScript = undefined; feedback.textContent = copy.unavailable; });
  }

  function showForm(trigger, container, parent) {
    if (submit.disabled) return;
    if (container !== form.parentNode) {
      removeWidget();
      container.append(form);
    }
    if (form.hidden) requestChallenge();
    invoker?.setAttribute("aria-expanded", "false");
    invoker = trigger;
    trigger.setAttribute("aria-expanded", "true");
    parentId = parent?.id ?? null;
    const label = form.querySelector("[data-reply-label]");
    label.textContent = parent ? copy.replying + displayName(parent) : "";
    label.hidden = !parent;
    form.elements.body.placeholder = parent ? copy.quick : "";
    feedback.textContent = result.textContent = "";
    form.hidden = form.inert = false;
    (parent || form.elements.name.disabled ? form.elements.body : form.elements.name).focus();
    startWidget();
  }

  function closeForm() {
    form.hidden = form.inert = true;
    removeWidget();
    form.reset();
    countCharacters();
    form.elements.name.disabled = false;
    feedback.textContent = "";
    invoker?.setAttribute("aria-expanded", "false");
    invoker?.focus({ preventScroll: true });
  }

  async function solve(value) {
    const encoder = new TextEncoder();
    for (let nonce = 0; nonce < 1_000_000; nonce++) {
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value + ":" + nonce)));
      if (digest[0] === 0 && digest[1] < 16) return String(nonce);
    }
    throw new Error();
  }

  open.addEventListener("click", () => {
    if (!form.hidden && invoker === open) closeForm();
    else showForm(open, home);
  });
  form.elements.body.addEventListener("input", countCharacters);
  cancel.addEventListener("click", closeForm);
  form.elements.anonymous.addEventListener("change", () => { form.elements.name.disabled = form.elements.anonymous.checked; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const wait = Math.ceil((retryAt - Date.now()) / 1000);
    if (wait > 0) {
      feedback.textContent = en ? `Try again in ${wait} seconds.` : `Coba lagi dalam ${wait} detik.`;
      return;
    }
    if (!challengeAt) { requestChallenge(); feedback.textContent = copy.verification; return; }
    if (antiBot && performance.now() - challengeAt < 3000) { feedback.textContent = copy.early; return; }
    if (antiBot && sitekey && !token) { startWidget(); feedback.textContent = copy.verification; return; }
    submit.disabled = cancel.disabled = open.disabled = true;
    feedback.textContent = copy.checking;
    try {
      const value = await challenge;
      if (!value) throw new Error();
      const data = Object.fromEntries(new FormData(form));
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, anonymous: form.elements.anonymous.checked, post, parentId,
          challenge: value, ...(antiBot ? (sitekey ? { turnstile: token } : { proof: await solve(value) }) : {}) }),
      });
      const body = await response.json();
      if (!response.ok) {
        const errors = {
          COMMENT_CONTENT_REJECTED: copy.rejected, COMMENT_DUPLICATE: copy.duplicate, COMMENT_RATE_LIMIT: copy.limited,
          COMMENT_LENGTH: copy.length, COMMENT_EMAIL_REQUIRED: copy.email, COMMENT_NAME_REQUIRED: copy.name,
          COMMENT_REPLIES_DISABLED: copy.closed, COMMENTS_CLOSED: copy.closed, COMMENT_TOO_FAST: copy.early, COMMENT_CHALLENGE_EXPIRED: copy.expired,
          TURNSTILE_FAILED: copy.verification, TURNSTILE_UNAVAILABLE: copy.unavailable,
        };
        feedback.textContent = errors[body.error] ?? copy.failed;
        if (body.error === "COMMENT_CHALLENGE_EXPIRED") requestChallenge();
        return;
      }
      open.disabled = false;
      const replyTrigger = invoker !== open;
      closeForm();
      retryAt = Date.now() + cooldown * 1000;
      try { sessionStorage.setItem(cooldownKey, String(retryAt)); } catch {}
      result.textContent = (en ? "Thank you! " : "Terima kasih! ") + (body.status === "approved" ? copy.approved : copy.pending);
      if (body.status === "approved") {
        if (replyTrigger) open.focus({ preventScroll: true });
        await refresh();
      }
    } catch { feedback.textContent = copy.failed; }
    finally {
      token = "";
      if (widget !== undefined) window.turnstile.reset(widget);
      submit.disabled = cancel.disabled = open.disabled = false;
    }
  });
})();
