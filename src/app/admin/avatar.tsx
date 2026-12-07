"use client";

import Image from "next/image";

export function Avatar({ name, url, className }: { name: string; url?: string | null; className: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  return <span aria-hidden="true" className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-rule bg-paper font-bold text-accent ${className}`}>
    {initials}
    {url && <Image key={url} src={url} alt="" fill unoptimized className="bg-paper object-cover"
      onError={(event) => { event.currentTarget.hidden = true; }} />}
  </span>;
}
