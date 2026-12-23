import type { CSSProperties } from "react";
import type { publicAds } from "../services/ads";
import { adDimensions, placements } from "../../lib/ads-input";

type Delivery = Awaited<ReturnType<typeof publicAds>>;
export function articleSlot(ads: Delivery, position: keyof typeof placements) {
  const style: Record<string, string> = {};
  for (const device of ["desktop", "tablet", "mobile"] as const) {
    const small = device !== "desktop";
    const eligible = ads.banners.filter(item => item.position === position && item.devices[device]);
    const heights = new Set<string>();
    for (const item of eligible) {
      const { width, height } = small ? item.mobile : item;
      heights.add(`min(${height}px, ${100 * height / width}cqi)`);
      if (item.kind === "promo") heights.add("9rem");
    }
    if (!eligible.length && ads.vacancies.includes(position) && !(small && position === "right")) {
      const { width, height } = adDimensions(position, small);
      heights.add(position === "right" ? `min(${height}px, ${100 * height / width}cqi)` : "100px");
    }
    if (heights.size) style["--" + device + "-height"] = "max(" + [...heights].join(",") + ")";
  }
  return {
    "data-ad-slot": position, "data-placement": placements[position],
    "data-testid": "article-" + position + "-slot", style: style as CSSProperties,
  };
}
