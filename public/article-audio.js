/* global HTMLAudioElement, HTMLElement, customElements */
(() => {
  if (customElements.get("article-audio")) return;

  const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const labels = {
    id: { player: "Pemutar audio", play: "Putar", pause: "Jeda", progress: "Posisi pemutaran",
      speed: "Kecepatan pemutaran", volume: "Volume", mute: "Bisukan", unmute: "Aktifkan suara", error: "Audio tidak dapat diputar." },
    en: { player: "Audio player", play: "Play", pause: "Pause", progress: "Playback position",
      speed: "Playback speed", volume: "Volume", mute: "Mute", unmute: "Unmute", error: "Audio could not be played." },
  };

  function format(seconds) {
    const total = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
    return [Math.floor(total / 60), total % 60].map((part) => String(part).padStart(2, "0")).join(":");
  }

  function element(tag, properties = {}) {
    return Object.assign(document.createElement(tag), properties);
  }

  function describe(node, label) {
    node.setAttribute("aria-label", label);
    node.title = label;
  }

  function range(max, step, value, label) {
    const slider = element("input", { type: "range", min: "0", max, step, value });
    describe(slider, label);
    return slider;
  }

  customElements.define("article-audio", class extends HTMLElement {
    connectedCallback() {
      queueMicrotask(() => {
        if (this.isConnected && !this.querySelector(".article-audio-controls")) this.enhance();
      });
    }

    enhance() {
      const audio = this.querySelector("audio");
      if (!(audio instanceof HTMLAudioElement) || !audio.getAttribute("src")) return;
      const lang = (this.closest("[lang]")?.lang || document.documentElement.lang).split("-")[0];
      const t = labels[lang] ?? labels.id;
      const controls = element("div", { className: "article-audio-controls" });
      controls.setAttribute("role", "group");
      describe(controls, t.player);

      const play = element("button", { type: "button" });
      const mute = element("button", { type: "button" });
      const progress = range("0", "0.01", "0", t.progress);
      const volume = range("1", "0.01", String(audio.volume), t.volume);
      const time = element("span", { className: "article-audio-time" });
      const speed = element("select");
      describe(speed, t.speed);
      for (const value of speeds) speed.add(element("option", { value: String(value), text: value + "×" }));
      const status = element("span", { className: "article-audio-error", hidden: true });
      status.setAttribute("role", "status");

      const timeline = element("div", { className: "article-audio-timeline" });
      timeline.append(progress, time);
      const settings = element("div", { className: "article-audio-settings" });
      settings.append(speed, mute, volume);
      controls.append(play, timeline, settings, status);
      this.append(controls);
      speed.dataset.selectSize = "sm";
      speed.dataset.selectClass = "article-speed-trigger";
      let speedControl;
      void import("/code-tools/single-select.js").then(({ mountSingleSelect }) => {
        if (speed.isConnected) speedControl = mountSingleSelect(speed);
      }).catch(() => { /* Keep the native speed control. */ });
      audio.hidden = true;

      function syncProgress() {
        const available = Number.isFinite(audio.duration) && audio.duration > 0;
        progress.disabled = !available;
        progress.max = available ? String(audio.duration) : "0";
        progress.value = String(audio.currentTime);
        time.textContent = format(audio.currentTime) + " / " + format(audio.duration);
        progress.setAttribute("aria-valuetext", time.textContent);
      }

      function syncPlayback() {
        describe(play, audio.paused ? t.play : t.pause);
        play.textContent = audio.paused ? "▶" : "❚❚";
        speed.value = String(audio.playbackRate);
        speedControl?.sync();
      }

      function syncVolume() {
        const silent = audio.muted || audio.volume === 0;
        describe(mute, silent ? t.unmute : t.mute);
        mute.textContent = silent ? "🔇" : "🔊";
        volume.value = audio.muted ? "0" : String(audio.volume);
      }

      function reportError() {
        status.textContent = t.error;
        status.hidden = false;
      }

      play.addEventListener("click", () => {
        if (audio.paused) {
          status.hidden = true;
          audio.play().catch(reportError);
        } else audio.pause();
      });
      progress.addEventListener("input", () => { if (!progress.disabled) audio.currentTime = progress.valueAsNumber; });
      speed.addEventListener("change", () => { audio.playbackRate = Number(speed.value); });
      mute.addEventListener("click", () => {
        if (audio.volume === 0) audio.volume = 0.5;
        audio.muted = mute.getAttribute("aria-label") === t.mute;
        syncVolume();
      });
      volume.addEventListener("input", () => {
        audio.volume = volume.valueAsNumber;
        audio.muted = false;
        syncVolume();
      });
      for (const event of ["loadedmetadata", "timeupdate", "durationchange", "emptied"]) audio.addEventListener(event, syncProgress);
      for (const event of ["play", "pause", "ended", "ratechange"]) audio.addEventListener(event, syncPlayback);
      audio.addEventListener("volumechange", syncVolume);
      audio.addEventListener("error", reportError);
      if (audio.error) reportError();
      syncProgress();
      syncPlayback();
      syncVolume();
    }
  });
})();
