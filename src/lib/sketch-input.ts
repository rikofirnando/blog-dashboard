import { z } from "zod";

export const sketchWidth = 960;
export const sketchHeight = 540;
export const sketchTools = ["pen", "line", "rectangle", "ellipse", "arrow", "text", "eraser"] as const;
export const sketchBackgrounds = ["white", "transparent", "grid"] as const;
const point = z.tuple([z.number().int().min(0).max(sketchWidth), z.number().int().min(0).max(sketchHeight)]);
export const sketchInput = z.object({
  background: z.enum(sketchBackgrounds),
  strokes: z.array(z.object({
    tool: z.enum(sketchTools), color: z.string().regex(/^#[a-f0-9]{6}$/i),
    width: z.number().int().min(1).max(32), points: z.array(point).min(1).max(2000), text: z.string().max(120).optional(),
  })).max(300),
}).refine(({ strokes }) => strokes.reduce((total, stroke) => total + stroke.points.length, 0) <= 15_000);

export const sketchDocumentBudget = 900_000;

export function sketchFitsDocument(content: unknown, attributes: unknown, previous?: unknown) {
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
  return bytes(content) + bytes(attributes) - (previous ? bytes(previous) : 0) <= sketchDocumentBudget;
}

export const sketchPng = z.string().max(700_000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/);
export type Sketch = z.infer<typeof sketchInput>;
