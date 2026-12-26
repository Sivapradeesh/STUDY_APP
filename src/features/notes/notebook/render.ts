import { PAGE_HEIGHT, PAGE_WIDTH } from "@/services/notes";
import { outlineOf, pathFromOutline, TOOL_ALPHA, type Stroke } from "./ink";
import { drawTemplate } from "./templates";

export const PAPER = "#fdfcf8";
export const PAPER_LINE = "rgba(90, 120, 150, 0.28)";

const pathCache = new WeakMap<Stroke, Path2D>();

export function strokePath2D(stroke: Stroke): Path2D {
  let path = pathCache.get(stroke);
  if (!path) {
    path = new Path2D(pathFromOutline(outlineOf(stroke)));
    pathCache.set(stroke, path);
  }
  return path;
}

const grainCache = new Map<string, CanvasPattern | null>();

/** Grainy fill that gives the pencil its texture. */
function pencilFill(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | string {
  const cached = grainCache.get(color);
  if (cached !== undefined) return cached ?? color;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 24;
  const t = tile.getContext("2d")!;
  t.fillStyle = color;
  t.fillRect(0, 0, 24, 24);
  const image = t.getImageData(0, 0, 24, 24);
  let seed = 7;
  for (let i = 3; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    image.data[i] = 120 + (seed % 136);
  }
  t.putImageData(image, 0, 0);
  const pattern = ctx.createPattern(tile, "repeat");
  grainCache.set(color, pattern);
  return pattern ?? color;
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, live = false) {
  const path = live ? new Path2D(pathFromOutline(outlineOf(stroke, false))) : strokePath2D(stroke);
  ctx.save();
  ctx.globalAlpha = TOOL_ALPHA[stroke.t];
  if (stroke.t === "highlighter") ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = stroke.t === "pencil" ? pencilFill(ctx, stroke.c) : stroke.c;
  ctx.fill(path);
  ctx.restore();
}

/** Paints paper, template and ink. `scale` maps page units to canvas pixels. */
export function paintPage(ctx: CanvasRenderingContext2D, template: string, strokes: Stroke[], scale: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawTemplate(ctx, template, PAGE_WIDTH, PAGE_HEIGHT, PAPER_LINE);
  for (const stroke of strokes) drawStroke(ctx, stroke);
}
