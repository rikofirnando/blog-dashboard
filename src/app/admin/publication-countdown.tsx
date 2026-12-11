"use client";

import { useEffect, useState } from "react";

export function PublicationCountdown({ at }: { at: string }) {
  const [minutes, setMinutes] = useState<number>();
  useEffect(() => {
    const update = () => setMinutes(Math.max(0, Math.ceil((Date.parse(at) - Date.now()) / 60_000)));
    update();
    const timer = window.setInterval(update, 15_000);
    return () => window.clearInterval(timer);
  }, [at]);
  if (minutes === undefined) return null;
  if (minutes === 0) return <span>Menunggu publikasi</span>;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return <span>{[days ? days + " hari" : "", hours ? hours + " jam" : "", (minutes % 60) + " menit"].filter(Boolean).join(" ")} lagi</span>;
}
