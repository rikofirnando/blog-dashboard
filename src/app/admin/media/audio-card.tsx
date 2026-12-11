"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

function seconds(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function durationLabel(value: number) {
  if (!seconds(value)) return "—";
  const total = Math.max(1, Math.round(value));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total % 3600 / 60);
  return [hours && `${hours} jam`, minutes && `${minutes} menit`, !hours && total % 60 && `${total % 60} detik`].filter(Boolean).join(" ");
}

function clock(value: number) {
  const total = Math.floor(seconds(value));
  const hours = Math.floor(total / 3600);
  const parts = [Math.floor(total % 3600 / 60), total % 60];
  return [...(hours ? [hours] : []), ...parts].map((part) => String(part).padStart(2, "0")).join(":");
}

export function AudioDuration({ value }: { value?: number | string | null }) {
  return durationLabel(Number(value));
}

export function AudioArtwork({ playing }: { playing: boolean }) {
  return <span aria-hidden="true" className="audio-library-cover grid h-full place-items-center">
    <span className="flex flex-col items-center gap-3">
      <span className="grid size-12 place-items-center rounded-full border border-rule bg-card text-accent"><Icon name="audio" /></span>
      <span className="audio-library-bars flex h-6 items-end gap-1 text-accent" data-playing={playing}>
        {[0, 1, 2, 3, 4].map((bar) => <span key={bar} className="w-1 rounded-full bg-current" />)}
      </span>
    </span>
  </span>;
}

const control = "size-9 min-h-0 min-w-0 rounded-full p-0";

let activeAudio: HTMLAudioElement | undefined;

export function AudioControls({ url, playing, onPlaying, knownDuration }: {
  url: string; playing: boolean; onPlaying: (value: boolean) => void; knownDuration?: number;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const audio = player.current;
    return () => {
      if (audio && activeAudio === audio) {
        audio.pause();
        activeAudio = undefined;
      }
    };
  }, []);
  const label = playing ? "Jeda audio" : "Putar audio";
  const mute = muted ? "Bunyikan audio" : "Bisukan audio";

  return <div className="space-y-2 border-t border-rule px-3 py-3">
    <audio src={url} ref={player} preload="none" onPlay={(event) => {
      const audio = event.currentTarget;
      if (activeAudio && activeAudio !== audio) activeAudio.pause();
      activeAudio = audio;
      onPlaying(true);
    }} onPause={() => onPlaying(false)}
      onEnded={() => onPlaying(false)} onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
      onDurationChange={(event) => setDuration(seconds(event.currentTarget.duration))}
      onVolumeChange={(event) => setMuted(event.currentTarget.muted)} />
    <input className="audio-library-seek block w-full cursor-pointer disabled:cursor-default" aria-label="Posisi putar audio"
      type="range" min={0} max={duration} step={0.1} disabled={!duration} value={Math.min(current, duration)}
      style={{ "--audio-progress": `${duration ? current / duration * 100 : 0}%` } as React.CSSProperties}
      onChange={(event) => {
        const next = Number(event.target.value);
        if (player.current) player.current.currentTime = next;
        setCurrent(next);
      }} />
    <div className="flex flex-wrap items-center gap-1.5">
      <Button className={control} aria-label={label} title={label} onClick={() => {
        const audio = player.current;
        if (!audio) return;
        setError(false);
        if (audio.paused) void audio.play().catch(() => setError(true));
        else audio.pause();
      }}><Icon name={playing ? "pause" : "play"} /></Button>
      <Button variant="ghost" className={control} aria-label="Hentikan audio" title="Hentikan audio" onClick={() => {
        const audio = player.current;
        if (!audio) return;
        audio.pause();
        if (duration) audio.currentTime = 0;
        setCurrent(0);
      }}><Icon name="stop" /></Button>
      <Button variant="ghost" className={control} aria-label={mute} title={mute} onClick={() => {
        if (player.current) player.current.muted = !player.current.muted;
      }}><Icon name={muted ? "mute" : "volume"} /></Button>
      <span className="ml-auto whitespace-nowrap text-xs tabular-nums text-muted">{clock(current)} / {clock(duration || knownDuration || 0)}</span>
    </div>
    {error && <p role="alert" className="text-xs text-muted">Audio tidak dapat diputar.</p>}
  </div>;
}
