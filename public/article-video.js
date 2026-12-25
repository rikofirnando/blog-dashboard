(() => {
  const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
  const initialized = new WeakMap();
  const labels = {
    id: ["Putar", "Jeda", "Posisi video", "Volume video", "Bisukan", "Aktifkan suara", "Kecepatan pemutaran", "Layar penuh", "Video tidak dapat diputar."],
    en: ["Play", "Pause", "Video position", "Video volume", "Mute", "Unmute", "Playback speed", "Fullscreen", "Video could not be played."],
  };

  function control(tag, name, props = {}) {
    const element = Object.assign(document.createElement(tag), props);
    element.setAttribute("aria-label", name);
    if (tag !== "input") element.title = name;
    return element;
  }

  function clock(value) {
    const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  function translated(video) {
    const lang = window.location.pathname === "/preview/studio" ? document.documentElement.lang
      : video.closest("[lang]")?.lang || document.documentElement.lang;
    return labels[lang.split("-")[0]] ?? labels.id;
  }

  function describe(element, name) {
    element.setAttribute("aria-label", name);
    if (element.tagName !== "INPUT") element.title = name;
  }

  function enhance(video) {
    if (initialized.has(video) || !video.controls || !video.closest(".article-body")) return;
    let [playLabel, pauseLabel, positionLabel, volumeLabel, muteLabel, unmuteLabel, speedLabel, fullscreenLabel, errorLabel] = translated(video);

    let player = video.closest("[data-video-player]");
    if (!player) {
      player = document.createElement("div");
      player.className = "article-video-player";
      if (video.style.width) {
        player.style.width = video.style.width;
        video.style.width = "";
      }
      if (video.dataset.align) player.dataset.align = video.dataset.align;
      if (video.dataset.width) player.dataset.width = video.dataset.width;
      video.before(player);
      player.append(video);
      if (video.dataset.caption) {
        const caption = document.createElement("p");
        caption.className = "article-video-caption";
        caption.textContent = video.dataset.caption;
        player.append(caption);
      }
    }

    const bar = document.createElement("div");
    bar.className = "article-video-bar";
    bar.setAttribute("role", "group");
    const play = control("button", playLabel, { type: "button" });
    const seek = control("input", positionLabel, { type: "range", min: "0", step: "0.01" });
    const time = document.createElement("span");
    time.className = "article-video-time";
    const mute = control("button", muteLabel, { type: "button", textContent: "🔊" });
    const volume = control("input", volumeLabel, { type: "range", min: "0", max: "1", step: "0.05", className: "article-video-volume" });
    const rate = control("select", speedLabel);
    for (const speed of speeds) rate.add(Object.assign(document.createElement("option"), { value: String(speed), textContent: speed + "x" }));
    const fullscreen = control("button", fullscreenLabel, { type: "button", textContent: "⛶" });
    const status = document.createElement("span");
    status.className = "article-video-status";
    status.setAttribute("role", "status");
    status.hidden = true;
    const timeline = document.createElement("div");
    timeline.className = "article-video-timeline";
    timeline.append(seek, time);
    bar.append(play, timeline, mute, volume, rate, fullscreen, status);
    video.after(bar);
    rate.dataset.selectSize = "sm";
    rate.dataset.selectClass = "article-speed-trigger";
    let rateControl;
    void import("/code-tools/single-select.js").then(({ mountSingleSelect }) => {
      if (rate.isConnected) rateControl = mountSingleSelect(rate);
    }).catch(() => { /* Keep the native speed control. */ });

    function changePlayback() {
      if (video.paused) {
        status.hidden = true;
        void video.play().catch(reportError);
      } else video.pause();
    }
    function reportError() {
      status.textContent = errorLabel;
      status.hidden = false;
    }
    function syncPlayback() {
      play.textContent = video.paused ? "▶" : "❚❚";
      play.title = video.paused ? playLabel : pauseLabel;
      play.setAttribute("aria-label", play.title);
    }
    function syncTime() {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      seek.disabled = duration <= 0;
      seek.max = String(duration);
      seek.value = String(video.currentTime);
      time.textContent = clock(video.currentTime) + " / " + clock(duration);
      seek.setAttribute("aria-valuetext", time.textContent);
    }
    function syncVolume() {
      const silent = video.muted || video.volume === 0;
      mute.textContent = silent ? "🔇" : "🔊";
      mute.title = silent ? unmuteLabel : muteLabel;
      mute.setAttribute("aria-label", mute.title);
      volume.value = String(video.muted ? 0 : video.volume);
    }
    function syncRate() {
      rate.value = String(video.playbackRate);
      rateControl?.sync();
    }
    function syncLanguage() {
      [playLabel, pauseLabel, positionLabel, volumeLabel, muteLabel, unmuteLabel, speedLabel, fullscreenLabel, errorLabel] = translated(video);
      bar.setAttribute("aria-label", speedLabel === labels.en[6] ? "Video controls" : "Kontrol pemutaran video");
      describe(seek, positionLabel);
      describe(volume, volumeLabel);
      describe(rate, speedLabel);
      describe(fullscreen, fullscreenLabel);
      if (!status.hidden) reportError();
      syncPlayback();
      syncVolume();
    }
    play.addEventListener("click", changePlayback);
    video.addEventListener("click", changePlayback);
    video.addEventListener("play", syncPlayback);
    video.addEventListener("pause", syncPlayback);
    video.addEventListener("ended", syncPlayback);
    for (const event of ["loadedmetadata", "durationchange", "timeupdate", "emptied"]) video.addEventListener(event, syncTime);
    seek.addEventListener("input", () => { video.currentTime = Number(seek.value); });
    mute.addEventListener("click", () => {
      if (!video.muted && video.volume === 0) video.volume = 1;
      else video.muted = !video.muted;
    });
    volume.addEventListener("input", () => {
      video.volume = Number(volume.value);
      video.muted = false;
    });
    video.addEventListener("volumechange", syncVolume);
    rate.addEventListener("change", () => {
      try { video.playbackRate = Number(rate.value); }
      finally { syncRate(); }
    });
    video.addEventListener("ratechange", syncRate);
    fullscreen.addEventListener("click", () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(reportError);
      else if (document.fullscreenEnabled && player.requestFullscreen) void player.requestFullscreen().catch(reportError);
      else video.webkitEnterFullscreen?.();
    });
    video.addEventListener("error", reportError);
    syncLanguage();
    syncTime();
    syncRate();
    initialized.set(video, syncLanguage);
    video.controls = false;
  }

  const selector = "video[src]";
  if (window.location.pathname === "/preview/studio") {
    new MutationObserver(() => {
      document.querySelectorAll(selector).forEach((video) => initialized.get(video)?.());
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }
  document.querySelectorAll(selector).forEach(enhance);
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes) for (const node of addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(selector)) enhance(node);
      else node.querySelectorAll(selector).forEach(enhance);
    }
  }).observe(document.body, { childList: true, subtree: true });
})();
