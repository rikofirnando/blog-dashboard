import { sketchHeight, sketchWidth, type Sketch } from "@/lib/sketch-input";

export type Stroke = Sketch["strokes"][number];
export type Point = Stroke["points"][number];

export const widthOf = (sketch: Sketch) => sketch.canvasWidth ?? sketchWidth;
export const heightOf = (sketch: Sketch) => sketch.canvasHeight ?? sketchHeight;

export const pencilTools = new Set(["pen", "highlighter", "eraser"]);
const lineTools = new Set(["line", "dashed", "arrow", "doubleArrow", "orthogonal"]);
const aliases: Partial<Record<Stroke["tool"], Stroke["tool"]>> = {
  database: "cylinder", internet: "cloud", process: "rectangle", decision: "diamond", inputOutput: "parallelogram",
};

const polygon = (path: Path2D, points: number[][], x: number, y: number, w: number, h: number) => {
  points.forEach(([px, py], index) => {
    if (index) path.lineTo(x + px * w, y + py * h);
    else path.moveTo(x + px * w, y + py * h);
  });
  path.closePath();
};

export function bounds(stroke: Stroke) {
  const xs = stroke.points.map(([x]) => x);
  const ys = stroke.points.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function geometry(stroke: Stroke) {
  const tool = aliases[stroke.tool] ?? stroke.tool;
  const path = new Path2D();
  const details = new Path2D();
  const { x, y, w, h } = bounds(stroke);
  const [ax, ay] = stroke.points[0];
  const [bx, by] = stroke.points.at(-1)!;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const draw = (...points: number[][]) => polygon(path, points, x, y, w, h);
  const segment = (px: number, py: number, qx: number, qy: number) => {
    details.moveTo(x + px * w, y + py * h);
    details.lineTo(x + qx * w, y + qy * h);
  };

  if (pencilTools.has(tool)) {
    path.moveTo(ax, ay);
    if (stroke.points.length === 1) path.lineTo(ax + .01, ay);
    else stroke.points.slice(1).forEach(([px, py]) => path.lineTo(px, py));
    return { path, details, closed: false };
  }
  if (lineTools.has(tool)) {
    path.moveTo(ax, ay);
    if (tool === "orthogonal") {
      path.lineTo(cx, ay);
      path.lineTo(cx, by);
    }
    path.lineTo(bx, by);
    function arrow(fromX: number, fromY: number, toX: number, toY: number) {
      const angle = Math.atan2(toY - fromY, toX - fromX);
      const length = Math.max(12, stroke.width * 3);
      for (const sign of [-1, 1]) {
        const wing = angle + sign * Math.PI / 6;
        path.moveTo(toX, toY);
        path.lineTo(toX - Math.cos(wing) * length, toY - Math.sin(wing) * length);
      }
    }
    if (tool === "arrow" || tool === "doubleArrow") arrow(ax, ay, bx, by);
    if (tool === "doubleArrow") arrow(bx, by, ax, ay);
    return { path, details, closed: false };
  }

  switch (tool) {
    case "rounded":
    case "terminator":
      path.roundRect(x, y, w, h, Math.min(w, h) * (tool === "terminator" ? .5 : .2));
      break;
    case "ellipse":
      path.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "parallelogram": draw([.2, 0], [1, 0], [.8, 1], [0, 1]); break;
    case "diamond": draw([.5, 0], [1, .5], [.5, 1], [0, .5]); break;
    case "triangle": draw([.5, 0], [1, 1], [0, 1]); break;
    case "hexagon": draw([.24, 0], [.76, 0], [1, .5], [.76, 1], [.24, 1], [0, .5]); break;
    case "callout": draw([0, 0], [1, 0], [1, .76], [.49, .76], [.22, 1], [.26, .76], [0, .76]); break;
    case "star":
      draw(...Array.from({ length: 10 }, (_, index) => {
        const radians = index * Math.PI / 5 - Math.PI / 2;
        const radius = index % 2 ? .23 : .5;
        return [.5 + Math.cos(radians) * radius, .5 + Math.sin(radians) * radius];
      }));
      break;
    case "cylinder": {
      const ry = h / 6;
      path.moveTo(x, y + ry);
      path.ellipse(cx, y + ry, w / 2, ry, 0, Math.PI, 0);
      path.lineTo(x + w, y + h - ry);
      path.ellipse(cx, y + h - ry, w / 2, ry, 0, 0, Math.PI);
      path.closePath();
      details.ellipse(cx, y + ry, w / 2, ry, 0, 0, Math.PI * 2);
      break;
    }
    case "cloud":
      path.moveTo(x + w * .21, y + h);
      path.bezierCurveTo(x - w * .09, y + h, x - w * .05, y + h * .25, x + w * .26, y + h * .32);
      path.bezierCurveTo(x + w * .27, y - h * .09, x + w * .62, y - h * .09, x + w * .70, y + h * .24);
      path.bezierCurveTo(x + w * .99, y + h * .12, x + w * 1.12, y + h, x + w * .80, y + h);
      path.closePath();
      break;
    case "document":
      path.moveTo(x, y);
      path.lineTo(x + w, y);
      path.lineTo(x + w, y + h * .8);
      path.bezierCurveTo(x + w * .7, y + h * 1.3, x + w * .25, y + h * .54, x, y + h);
      path.closePath();
      break;
    case "subprocess":
      path.rect(x, y, w, h);
      segment(.14, 0, .14, 1); segment(.86, 0, .86, 1);
      break;
    case "router":
    case "accessPoint":
      path.roundRect(x, y + h * .48, w, h * .48, Math.min(w, h) * .12);
      segment(.23, .48, .23, .1); segment(.78, .48, .78, .1);
      for (const px of [.24, .4, .56, .72]) segment(px, .72, px + .03, .72);
      if (tool === "accessPoint") { segment(.42, .3, .5, .14); segment(.5, .14, .58, .3); }
      break;
    case "switch":
    case "server":
    case "firewall":
      path.roundRect(x, y, w, h, Math.min(w, h) * .08);
      if (tool === "switch") {
        for (const px of [.1, .25, .40, .55, .70, .85]) details.rect(x + px * w, y + .38 * h, .08 * w, .24 * h);
      } else {
        for (const py of [.33, .66]) segment(0, py, 1, py);
        for (const [index, py] of [.08, .42, .75].entries()) {
          if (tool === "server") segment(.12, py + .08, .25, py + .08);
          else for (const px of index % 2 ? [.2, .5, .8] : [.33, .66]) segment(px, py - .08, px, Math.min(1, py + .25));
        }
      }
      break;
    case "laptop":
      draw([.18, 0], [.82, 0], [.82, .73], [1, 1], [0, 1], [.18, .73]);
      segment(.18, .73, .82, .73);
      break;
    case "phone":
      path.roundRect(x + w * .2, y, w * .6, h, Math.min(w, h) * .15);
      segment(.43, .85, .57, .85);
      break;
    default: path.rect(x, y, w, h);
  }
  return { path, details, closed: true };
}

export function hitStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, point: Point, fillOnly: boolean) {
  if (stroke.tool === "eraser" || (fillOnly && ["image", "text"].includes(stroke.tool))) return false;
  const { x, y, w, h } = bounds(stroke);
  const [px, py] = point;
  if (stroke.tool === "image") return px >= x && px <= x + w && py >= y && py <= y + h;
  if (stroke.tool === "text") {
    const size = stroke.fontSize ?? Math.max(14, stroke.width * 4);
    ctx.save();
    ctx.font = textFont(stroke, size);
    const textWidth = ctx.measureText(stroke.text ?? "").width;
    ctx.restore();
    return px >= x && px <= x + textWidth && py >= y && py <= y + size;
  }
  const { path, closed } = geometry(stroke);
  if (closed && ctx.isPointInPath(path, px, py)) return true;
  if (fillOnly) return false;
  ctx.save();
  ctx.lineWidth = Math.max(12, stroke.width);
  ctx.lineCap = "round";
  const hit = ctx.isPointInStroke(path, px, py);
  ctx.restore();
  return hit;
}

const textFont = (stroke: Stroke, size: number) =>
  `${stroke.italic ? "italic " : ""}${stroke.bold ? "bold " : ""}${size}px ${stroke.font ?? "sans-serif"}`;

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, images: Map<string, HTMLImageElement>) {
  const { tool, color, width, points } = stroke;
  ctx.save();
  ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
  ctx.globalAlpha = tool === "highlighter" ? .3 : 1;
  ctx.lineWidth = tool === "highlighter" ? Math.max(width, 12) : width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.fillStyle = stroke.fill ?? color;
  if (tool === "dashed") ctx.setLineDash([width * 3, width * 2]);
  if (tool === "text") {
    const [x, y] = points[0];
    ctx.font = textFont(stroke, stroke.fontSize ?? Math.max(14, width * 4));
    ctx.textBaseline = "top";
    ctx.fillText(stroke.text ?? "", x, y);
  } else if (tool === "image") {
    const image = stroke.image ? images.get(stroke.image) : undefined;
    const { x, y, w, h } = bounds(stroke);
    if (image?.complete && image.naturalWidth) ctx.drawImage(image, x, y, w, h);
  } else {
    const { path, details, closed } = geometry(stroke);
    if (closed && stroke.fill) ctx.fill(path);
    ctx.stroke(path);
    ctx.stroke(details);
  }
  ctx.restore();
}

export function renderSketch(canvas: HTMLCanvasElement, sketch: Sketch, images: Map<string, HTMLImageElement>, pending?: Stroke, moving = -1) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = widthOf(sketch);
  const h = heightOf(sketch);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  sketch.strokes.forEach((stroke, index) => drawStroke(ctx, (index === moving && pending) || stroke, images));
  if (pending && moving < 0) drawStroke(ctx, pending, images);
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  if (sketch.background === "grid") {
    ctx.beginPath();
    ctx.strokeStyle = "#dbe5ef";
    ctx.lineWidth = 1;
    for (let x = .5; x < w; x += 24) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = .5; y < h; y += 24) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  }
  if (sketch.background !== "transparent") {
    ctx.fillStyle = sketch.backgroundColor ?? "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
