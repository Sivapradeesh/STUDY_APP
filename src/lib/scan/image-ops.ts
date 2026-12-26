/**
 * Image processing for the scanner, written as plain functions over RGBA pixel
 * buffers so they run in a Web Worker and in tests. No OpenCV: the document
 * finder is a light classic method (threshold → largest bright region → corners),
 * and the user can always drag the corners.
 */

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
export type Point = { x: number; y: number };
/** Corners in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

export type ScanFilter = "original" | "enhance" | "grayscale" | "bw";
export type ScanEdits = {
  /** Corners as fractions (0–1) of the original image. */
  quad: Quad;
  /** Quarter turns clockwise. */
  turns: number;
  filter: ScanFilter;
  /** −100…100. */
  brightness: number;
  /** −100…100. */
  contrast: number;
};

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export function createPixels(width: number, height: number): Pixels {
  return { data: new Uint8ClampedArray(width * height * 4), width, height };
}

// ── Grey levels ───────────────────────────────────────────────────────────────

export function toGray({ data, width, height }: Pixels): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }
  return out;
}

/** Box blur with an integral image (radius in pixels). */
export function boxBlur(src: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  if (radius < 1) return src.slice();
  const integral = integralImage(src, width, height);
  const out = new Uint8ClampedArray(src.length);
  const w1 = width + 1;
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const sum = integral[y1 * w1 + x1] - integral[y0 * w1 + x1] - integral[y1 * w1 + x0] + integral[y0 * w1 + x0];
      out[y * width + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

export function integralImage(src: ArrayLike<number>, width: number, height: number): Float64Array {
  const w1 = width + 1;
  const integral = new Float64Array(w1 * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += src[y * width + x];
      integral[(y + 1) * w1 + x + 1] = integral[y * w1 + x + 1] + row;
    }
  }
  return integral;
}

/** Otsu's threshold: the grey level that best separates dark from light. */
export function otsuThreshold(gray: Uint8ClampedArray): number {
  const histogram = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) histogram[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * histogram[t];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    weightB += histogram[t];
    if (weightB === 0) continue;
    const weightF = total - weightB;
    if (weightF === 0) break;
    sumB += t * histogram[t];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const between = weightB * weightF * (meanB - meanF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

// ── Finding the page ──────────────────────────────────────────────────────────

/**
 * Looks for a light page on a darker background. Returns its corners as
 * fractions of the image, or null when no clear page is found (then the whole
 * image is used and the user can adjust the corners).
 */
export function detectDocument(img: Pixels): Quad | null {
  const { width, height } = img;
  const gray = boxBlur(toGray(img), width, height, Math.max(1, Math.round(Math.min(width, height) / 120)));
  const threshold = otsuThreshold(gray);
  const mask = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) mask[i] = gray[i] > threshold ? 1 : 0;

  // Largest connected light region (4-connected flood fill).
  const labels = new Int32Array(gray.length);
  const stack = new Int32Array(gray.length);
  let bestLabel = 0;
  let bestSize = 0;
  let label = 0;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    label++;
    let size = 0;
    let top = 0;
    stack[top++] = start;
    labels[start] = label;
    while (top) {
      const i = stack[--top];
      size++;
      const x = i % width;
      if (x > 0 && mask[i - 1] && !labels[i - 1]) {
        labels[i - 1] = label;
        stack[top++] = i - 1;
      }
      if (x < width - 1 && mask[i + 1] && !labels[i + 1]) {
        labels[i + 1] = label;
        stack[top++] = i + 1;
      }
      if (i >= width && mask[i - width] && !labels[i - width]) {
        labels[i - width] = label;
        stack[top++] = i - width;
      }
      if (i < mask.length - width && mask[i + width] && !labels[i + width]) {
        labels[i + width] = label;
        stack[top++] = i + width;
      }
    }
    if (size > bestSize) {
      bestSize = size;
      bestLabel = label;
    }
  }
  if (bestSize < gray.length * 0.12 || bestSize > gray.length * 0.995) return null;

  // Corners: the region's extreme points along the two diagonals.
  let tl = { x: 0, y: 0, v: Infinity };
  let br = { x: 0, y: 0, v: -Infinity };
  let tr = { x: 0, y: 0, v: -Infinity };
  let bl = { x: 0, y: 0, v: Infinity };
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] !== bestLabel) continue;
    const x = i % width;
    const y = (i - x) / width;
    const s = x + y;
    const d = x - y;
    if (s < tl.v) tl = { x, y, v: s };
    if (s > br.v) br = { x, y, v: s };
    if (d > tr.v) tr = { x, y, v: d };
    if (d < bl.v) bl = { x, y, v: d };
  }
  const quad: Quad = [tl, tr, br, bl].map((p) => ({ x: (p.x + 0.5) / width, y: (p.y + 0.5) / height })) as Quad;
  if (!isConvex(quad) || quadArea(quad) < 0.12) return null;
  return quad;
}

export function quadArea(q: Quad): number {
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

export function isConvex(q: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

// ── Perspective correction ────────────────────────────────────────────────────

/** 3×3 matrix (row-major, last entry 1) mapping `from` points onto `to` points. */
export function homography(from: Point[], to: Point[]): number[] {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(a, b);
  return [...h, 1];
}

/** Gaussian elimination with partial pivoting. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-12) throw new Error("The corners don't form a page shape.");
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

export function applyHomography(h: number[], x: number, y: number): Point {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Output size for a quad (pixels in the source image), longest side capped. */
export function outputSize(quad: Quad, maxSide: number): { width: number; height: number } {
  const width = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
  const height = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Flattens the area inside `quad` (fractions of the image) into a rectangle. */
export function warpPerspective(src: Pixels, quad: Quad, maxSide: number): Pixels {
  const corners = quad.map((p) => ({ x: p.x * src.width, y: p.y * src.height })) as Quad;
  const { width, height } = outputSize(corners, maxSide);
  // Map output pixels back to source pixels.
  const h = homography(
    [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height },
    ],
    corners,
  );
  const out = createPixels(width, height);
  const sw = src.width;
  const sh = src.height;
  const s = src.data;
  const o = out.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = applyHomography(h, x + 0.5, y + 0.5);
      const fx = Math.min(sw - 1.001, Math.max(0, p.x - 0.5));
      const fy = Math.min(sh - 1.001, Math.max(0, p.y - 0.5));
      const x0 = fx | 0;
      const y0 = fy | 0;
      const dx = fx - x0;
      const dy = fy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const k = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c] + (s[i10 + c] - s[i00 + c]) * dx;
        const bottom = s[i01 + c] + (s[i11 + c] - s[i01 + c]) * dx;
        o[k + c] = top + (bottom - top) * dy;
      }
      o[k + 3] = 255;
    }
  }
  return out;
}

/** Rotates by quarter turns clockwise. */
export function rotateQuarter(src: Pixels, turns: number): Pixels {
  const t = ((turns % 4) + 4) % 4;
  if (t === 0) return src;
  const { width: w, height: h, data } = src;
  const out = createPixels(t === 2 ? w : h, t === 2 ? h : w);
  const ow = out.width;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let nx: number;
      let ny: number;
      if (t === 1) {
        nx = h - 1 - y;
        ny = x;
      } else if (t === 2) {
        nx = w - 1 - x;
        ny = h - 1 - y;
      } else {
        nx = y;
        ny = w - 1 - x;
      }
      const from = (y * w + x) * 4;
      const to = (ny * ow + nx) * 4;
      out.data[to] = data[from];
      out.data[to + 1] = data[from + 1];
      out.data[to + 2] = data[from + 2];
      out.data[to + 3] = 255;
    }
  }
  return out;
}

// ── Filters ───────────────────────────────────────────────────────────────────

/** Brightness and contrast, each −100…100, in place. */
export function adjust(img: Pixels, brightness: number, contrast: number) {
  if (!brightness && !contrast) return;
  const b = (brightness / 100) * 255 * 0.5;
  const c = Math.max(-99, Math.min(100, contrast));
  const factor = (259 * (c * 2.55 + 255)) / (255 * (259 - c * 2.55));
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = factor * (v + b - 128) + 128;
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }
}

export function grayscale(img: Pixels) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
}

/**
 * Estimates the paper colour at every point (a heavily smoothed "brightest
 * nearby" image), so shadows and uneven light can be divided out.
 */
function paperBackground(gray: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const step = Math.max(4, Math.round(Math.max(width, height) / 96));
  const sw = Math.ceil(width / step);
  const sh = Math.ceil(height / step);
  const small = new Uint8ClampedArray(sw * sh);
  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      let max = 0;
      const yEnd = Math.min(height, (sy + 1) * step);
      const xEnd = Math.min(width, (sx + 1) * step);
      for (let y = sy * step; y < yEnd; y += 2) for (let x = sx * step; x < xEnd; x += 2) max = Math.max(max, gray[y * width + x]);
      small[sy * sw + sx] = max;
    }
  }
  // Spread the brightest values a little (text strokes are thinner than a cell), then smooth.
  const dilated = new Uint8ClampedArray(small.length);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let max = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = Math.min(sh - 1, Math.max(0, y + dy));
        const xx = Math.min(sw - 1, Math.max(0, x + dx));
        max = Math.max(max, small[yy * sw + xx]);
      }
      dilated[y * sw + x] = max;
    }
  }
  const smooth = boxBlur(dilated, sw, sh, 2);
  // Bilinear upsample.
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const fy = Math.min(sh - 1, Math.max(0, y / step - 0.5));
    const y0 = fy | 0;
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(sw - 1, Math.max(0, x / step - 0.5));
      const x0 = fx | 0;
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      const top = smooth[y0 * sw + x0] + (smooth[y0 * sw + x1] - smooth[y0 * sw + x0]) * tx;
      const bottom = smooth[y1 * sw + x0] + (smooth[y1 * sw + x1] - smooth[y1 * sw + x0]) * tx;
      out[y * width + x] = top + (bottom - top) * ty;
    }
  }
  return out;
}

/** Whitens the paper, removes shadows and deepens the ink, keeping colour. */
export function enhance(img: Pixels) {
  const { width, height, data } = img;
  const background = paperBackground(toGray(img), width, height);
  for (let i = 0, p = 0; i < background.length; i++, p += 4) {
    const bg = Math.max(40, background[i]);
    for (let c = 0; c < 3; c++) {
      // Divide out the lighting, then push light greys to white and darken ink.
      const v = Math.min(1, data[p + c] / bg);
      const curved = v > 0.92 ? 1 : Math.pow(v / 0.92, 1.6);
      data[p + c] = curved * 255;
    }
  }
}

/** Crisp black and white that copes with shadows (threshold against the local paper colour). */
export function blackAndWhite(img: Pixels, sensitivity = 0.82) {
  const { width, height, data } = img;
  const gray = toGray(img);
  const background = paperBackground(gray, width, height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const v = gray[i] < background[i] * sensitivity ? 0 : 255;
    data[p] = data[p + 1] = data[p + 2] = v;
  }
}

/** The whole edit pipeline for one page. */
export function processPage(src: Pixels, edits: ScanEdits, maxSide: number): Pixels {
  const flat = warpPerspective(src, edits.quad, maxSide);
  const turned = rotateQuarter(flat, edits.turns);
  if (edits.filter === "enhance") enhance(turned);
  else if (edits.filter === "grayscale") grayscale(turned);
  else if (edits.filter === "bw") blackAndWhite(turned);
  adjust(turned, edits.brightness, edits.contrast);
  return turned;
}
