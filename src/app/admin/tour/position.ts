import type { Placement } from "./dashboardTours";

export type Box = { left: number; top: number; width: number; height: number };
const margin = 12;

export function positionTour(viewport: Box, card: Pick<Box, "width" | "height">, target?: Box, preferred: Placement = "bottom") {
  const centerX = viewport.left + (viewport.width - card.width) / 2;
  const centerY = viewport.top + (viewport.height - card.height) / 2;
  const maxX = viewport.left + viewport.width - card.width - margin;
  const maxY = viewport.top + viewport.height - card.height - margin;
  const minX = viewport.left + margin;
  const minY = viewport.top + margin;
  if (!target) return { left: centerX, top: centerY };
  if (viewport.width < 640) return { left: centerX, top: maxY };

  const gap = 14;
  const x = target.left + (target.width - card.width) / 2;
  const y = target.top + (target.height - card.height) / 2;
  const candidates = {
    bottom: { left: x, top: target.top + target.height + gap },
    top: { left: x, top: target.top - card.height - gap },
    left: { left: target.left - card.width - gap, top: y },
    right: { left: target.left + target.width + gap, top: y },
  };
  const opposite = { bottom: "top", top: "bottom", left: "right", right: "left" } as const;
  const order: Placement[] = [preferred, opposite[preferred], "bottom", "top", "right", "left"];
  const side = order.find(side => {
    const point = candidates[side];
    return side === "top" || side === "bottom"
      ? point.top >= minY && point.top <= maxY
      : point.left >= minX && point.left <= maxX;
  });
  const point = side ? candidates[side] : candidates[preferred];
  return {
    left: Math.max(minX, Math.min(maxX, point.left)),
    top: Math.max(minY, Math.min(maxY, point.top)),
  };
}
