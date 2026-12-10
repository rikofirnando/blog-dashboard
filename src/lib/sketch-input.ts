import { z } from "zod";

export const sketchWidth = 960;
export const sketchHeight = 540;
export const sketchMin = 160;
export const sketchMax = 2400;
export const sketchSizes = [
  ["Standar Blog", 800, 450], ["Wide 16:9", 1280, 720], ["Square 1:1", 800, 800],
  ["Diagram Arsitektur", 1200, 800], ["Mobile Portrait", 480, 800], ["A4 Landscape", 1123, 794],
] as const;
export const sketchShapes = ["rectangle", "rounded", "ellipse", "parallelogram", "diamond", "triangle", "hexagon", "cylinder", "cloud", "star", "callout"] as const;
export const sketchLines = ["line", "dashed", "arrow", "doubleArrow", "orthogonal"] as const;
export const networkSymbols = ["router", "switch", "firewall", "server", "internet", "laptop", "phone", "accessPoint", "database"] as const;
export const flowSymbols = ["terminator", "process", "decision", "inputOutput", "document", "subprocess"] as const;
export const sketchTools = ["pen", "highlighter", "text", "eraser", "image", ...sketchShapes, ...sketchLines, ...networkSymbols, ...flowSymbols] as const;
export const sketchBackgrounds = ["white", "transparent", "grid"] as const;
const point = z.tuple([z.number().int().min(-sketchMax).max(sketchMax * 2), z.number().int().min(-sketchMax).max(sketchMax * 2)]);
const dimension = z.number().int().min(sketchMin).max(sketchMax);
const color = z.string().regex(/^#[a-f0-9]{6}$/i);
export const sketchImage = z.string().max(220_000).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/);
export const sketchInput = z.object({
  background: z.enum(sketchBackgrounds),
  backgroundColor: color.optional(),
  canvasWidth: dimension.optional(),
  canvasHeight: dimension.optional(),
  strokes: z.array(z.object({
    tool: z.enum(sketchTools), color, fill: color.optional(), width: z.number().int().min(1).max(32),
    points: z.array(point).min(1).max(2000), text: z.string().max(120).optional(),
    fontSize: z.number().int().min(8).max(120).optional(), font: z.enum(["sans-serif", "serif", "monospace"]).optional(),
    bold: z.boolean().optional(), italic: z.boolean().optional(), image: sketchImage.optional(),
  }).refine((stroke) => stroke.tool !== "image" || !!stroke.image)).max(300),
}).refine(({ strokes }) => strokes.reduce((total, stroke) => total + stroke.points.length, 0) <= 15_000 &&
  strokes.reduce((total, stroke) => total + (stroke.image?.length ?? 0), 0) <= 575_000);

export const sketchDocumentBudget = 900_000;

export function sketchFitsDocument(content: unknown, attributes: unknown, previous?: unknown) {
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
  return bytes(content) + bytes(attributes) - (previous ? bytes(previous) : 0) <= sketchDocumentBudget;
}

export const sketchPng = z.string().max(700_000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/);
export type Sketch = z.infer<typeof sketchInput>;
