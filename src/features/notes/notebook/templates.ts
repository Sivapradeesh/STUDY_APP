/** Paper styles for handwritten pages, drawn in page coordinates (1240 × 1754). */
export type PageTemplate = "blank" | "ruled" | "grid" | "dotted" | "cornell";

export const PAGE_TEMPLATES: { id: PageTemplate; name: string }[] = [
  { id: "ruled", name: "Lined" },
  { id: "grid", name: "Grid" },
  { id: "dotted", name: "Dotted" },
  { id: "cornell", name: "Cornell" },
  { id: "blank", name: "Blank" },
];

export const LINE_GAP = 62;
const MARGIN_TOP = 150;
const CORNELL_CUE = 340;
const CORNELL_SUMMARY = 1440;

/** Draws the paper pattern. `ink` is the line colour for the current theme. */
export function drawTemplate(ctx: CanvasRenderingContext2D, template: string, width: number, height: number, ink: string) {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 1.5;
  if (template === "ruled" || template === "cornell") {
    ctx.beginPath();
    const bottom = template === "cornell" ? CORNELL_SUMMARY : height - 60;
    for (let y = MARGIN_TOP; y <= bottom; y += LINE_GAP) {
      ctx.moveTo(template === "cornell" ? CORNELL_CUE : 60, y);
      ctx.lineTo(width - 60, y);
    }
    ctx.stroke();
  }
  if (template === "ruled") {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "rgba(220, 80, 80, 0.45)";
    ctx.beginPath();
    ctx.moveTo(150, 40);
    ctx.lineTo(150, height - 40);
    ctx.stroke();
    ctx.restore();
  }
  if (template === "cornell") {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(CORNELL_CUE - 20, 60);
    ctx.lineTo(CORNELL_CUE - 20, CORNELL_SUMMARY + 30);
    ctx.moveTo(40, CORNELL_SUMMARY + 30);
    ctx.lineTo(width - 40, CORNELL_SUMMARY + 30);
    ctx.stroke();
  }
  if (template === "grid") {
    ctx.beginPath();
    for (let x = LINE_GAP; x < width; x += LINE_GAP) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = LINE_GAP; y < height; y += LINE_GAP) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }
  if (template === "dotted") {
    for (let x = LINE_GAP; x < width; x += LINE_GAP) {
      for (let y = LINE_GAP; y < height; y += LINE_GAP) {
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
