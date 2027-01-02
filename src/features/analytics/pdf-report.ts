import type { PDFFont, PDFPage, RGB } from "pdf-lib";

import { formatDuration, pluralize } from "@/lib/utilities/format";
import type { StudyAnalytics } from "@/services/stats";
import { bucketize, longestActiveRun, modeLabel, WEEKDAYS, type GoalResult } from "./report";

export type PdfReportInput = {
  data: StudyAnalytics;
  rangeLabel: string;
  grouping: "day" | "week" | "month";
  goals: GoalResult[];
  tasksCompleted: number | null;
  streak: { current: number; longest: number } | null;
  subjectName: (id: string | null) => string;
  /** Formats a YYYY-MM-DD key, e.g. "31 Dec 2026" (injected so output is predictable in tests). */
  formatDay: (key: string) => string;
  generatedLabel: string;
};

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const CONTENT = A4.width - MARGIN * 2;
const GOAL_LABEL = { daily: "Daily goal", weekly: "Weekly goal", monthly: "Monthly goal" } as const;
const PERIOD_NOUN = { daily: "day", weekly: "week", monthly: "month" } as const;

function hourLabel(h: number) {
  if (h === 0) return "12 am";
  if (h < 12) return `${h} am`;
  if (h === 12) return "12 pm";
  return `${h - 12} pm`;
}

/**
 * A printable study report built from the same figures as the Analytics page
 * (real sessions only). Built in the browser with pdf-lib; nothing is uploaded.
 */
export async function buildPdfReport(input: PdfReportInput): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Pulsera study report");
  pdf.setCreator("Pulsera");
  pdf.setProducer("Pulsera");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.09, 0.1, 0.12);
  const muted = rgb(0.42, 0.44, 0.48);
  const line = rgb(0.88, 0.89, 0.9);
  const track = rgb(0.93, 0.95, 0.95);
  const brand = rgb(0.05, 0.58, 0.53);

  // The standard PDF fonts only cover Western European characters; anything else
  // (for example a subject name in another script) is shown as "?" instead of failing.
  const supported = new Set(regular.getCharacterSet());
  const clean = (text: string) => [...text.replace(/\s+/g, " ")].map((ch) => (supported.has(ch.codePointAt(0)!) ? ch : "?")).join("");

  let page!: PDFPage;
  let y = 0;
  function newPage() {
    page = pdf.addPage([A4.width, A4.height]);
    y = A4.height - MARGIN;
  }
  function ensure(space: number) {
    if (y - space < MARGIN + 24) newPage();
  }
  function text(value: string, x: number, size: number, { font = regular, color = ink }: { font?: PDFFont; color?: RGB } = {}) {
    page.drawText(clean(value), { x, y, size, font, color });
  }
  function fit(value: string, width: number, size: number, font = regular) {
    let out = clean(value);
    if (font.widthOfTextAtSize(out, size) <= width) return out;
    while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > width) out = out.slice(0, -1);
    return `${out}…`;
  }
  function rightText(value: string, right: number, size: number, opts: { font?: PDFFont; color?: RGB } = {}) {
    const font = opts.font ?? regular;
    text(value, right - font.widthOfTextAtSize(clean(value), size), size, opts);
  }
  function heading(title: string, note?: string) {
    ensure(64);
    y -= 26;
    text(title, MARGIN, 13, { font: bold });
    if (note) rightText(note, MARGIN + CONTENT, 8.5, { color: muted });
    y -= 8;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + CONTENT, y }, thickness: 0.6, color: line });
    y -= 14;
  }

  const { data } = input;
  const t = data.totals;
  const daysInRange = Math.max(data.daily.length, 1);

  // ── Title ────────────────────────────────────────────────────────────────
  newPage();
  text("Study report", MARGIN, 22, { font: bold });
  y -= 18;
  text(`Pulsera · ${input.formatDay(data.from)} – ${input.formatDay(data.to)} (${input.rangeLabel})`, MARGIN, 10.5, { color: muted });
  y -= 13;
  text(`Time zone: ${data.time_zone} · Generated ${input.generatedLabel}`, MARGIN, 8.5, { color: muted });
  y -= 8;

  // ── Summary tiles ────────────────────────────────────────────────────────
  heading("Summary");
  const weeks = daysInRange / 7;
  const tiles: [string, string, string][] = [
    ["Total focus time", formatDuration(t.seconds), `${pluralize(t.active_days, "active day")} of ${daysInRange}`],
    ["Daily average", formatDuration(t.seconds / daysInRange), "across every day in the range"],
    ["Weekly average", weeks >= 1 ? formatDuration(t.seconds / weeks) : "—", weeks >= 1 ? "per 7 days" : "range is under a week"],
    ["Focus sessions", String(t.sessions), `${t.completed} completed · ${t.stopped} stopped early`],
    ["Average session", formatDuration(t.average_seconds), `longest ${formatDuration(t.longest_seconds)}`],
    ["Study streak", input.streak ? pluralize(input.streak.current, "day") : "—", input.streak ? `best ${pluralize(input.streak.longest, "day")}` : "not available"],
    ["Planner items done", input.tasksCompleted === null ? "—" : String(input.tasksCompleted), "tasks ticked off in the range"],
    ["Breaks", formatDuration(t.break_seconds), `${pluralize(t.pauses, "pause")} · ${pluralize(t.interruptions, "interruption")}`],
    ["Focus consistency", `${Math.round((t.active_days / daysInRange) * 100)}%`, `longest run ${pluralize(longestActiveRun(data.daily), "day")}`],
  ];
  const tileW = (CONTENT - 16) / 3;
  const tileH = 54;
  for (let row = 0; row < tiles.length / 3; row++) {
    ensure(tileH + 8);
    const top = y;
    for (let col = 0; col < 3; col++) {
      const tile = tiles[row * 3 + col];
      if (!tile) continue;
      const x = MARGIN + col * (tileW + 8);
      page.drawRectangle({ x, y: top - tileH, width: tileW, height: tileH, borderColor: line, borderWidth: 0.7, color: rgb(1, 1, 1) });
      y = top - 14;
      text(fit(tile[0], tileW - 16, 8), x + 8, 8, { color: muted });
      y = top - 32;
      text(fit(tile[1], tileW - 16, 15, bold), x + 8, 15, { font: bold });
      y = top - 46;
      text(fit(tile[2], tileW - 16, 7.5), x + 8, 7.5, { color: muted });
    }
    y = top - tileH - 8;
  }

  // ── Activity chart ───────────────────────────────────────────────────────
  const buckets = bucketize(data.daily, input.grouping);
  const groupingName = input.grouping === "day" ? "Daily" : input.grouping === "week" ? "Weekly" : "Monthly";
  heading(`${groupingName} activity`, "focus minutes");
  barChart(
    buckets.map((b) => ({ label: b.label.replace("Week of ", ""), value: b.seconds / 60 })),
    150,
    Math.ceil(buckets.length / 12),
  );

  // ── Goal completion ──────────────────────────────────────────────────────
  heading("Goal completion");
  if (!input.goals.length) {
    text("No study goals were set. Set daily, weekly or monthly goals in Settings to track them here.", MARGIN, 9, { color: muted });
    y -= 6;
  } else {
    for (const g of input.goals) {
      ensure(30);
      const pct = g.total ? g.met / g.total : 0;
      text(`${GOAL_LABEL[g.period]} · ${formatDuration(g.targetMinutes * 60)}`, MARGIN, 9.5, { font: bold });
      rightText(`reached in ${g.met} of ${pluralize(g.total, PERIOD_NOUN[g.period])} (${Math.round(pct * 100)}%)`, MARGIN + CONTENT, 9, { color: muted });
      y -= 9;
      page.drawRectangle({ x: MARGIN, y: y - 5, width: CONTENT, height: 5, color: track });
      if (pct > 0) page.drawRectangle({ x: MARGIN, y: y - 5, width: CONTENT * pct, height: 5, color: brand });
      y -= 18;
    }
  }

  // ── Subject distribution ─────────────────────────────────────────────────
  heading("Subject distribution");
  const subjects = data.by_subject.slice().sort((a, b) => b.seconds - a.seconds);
  if (!subjects.length || t.seconds === 0) {
    text("No focus time was recorded in this range.", MARGIN, 9, { color: muted });
    y -= 6;
  } else {
    const shown = subjects.slice(0, 12);
    const labelW = 150;
    const valueW = 92;
    for (const s of shown) {
      ensure(18);
      const share = s.seconds / t.seconds;
      text(fit(input.subjectName(s.subject_id), labelW - 8, 9), MARGIN, 9);
      const barX = MARGIN + labelW;
      const barW = CONTENT - labelW - valueW;
      page.drawRectangle({ x: barX, y: y - 1, width: barW, height: 8, color: track });
      page.drawRectangle({ x: barX, y: y - 1, width: Math.max(1, barW * share), height: 8, color: brand });
      rightText(`${formatDuration(s.seconds)} · ${Math.round(share * 100)}%`, MARGIN + CONTENT, 9, { color: muted });
      y -= 17;
    }
    if (subjects.length > shown.length) {
      text(`${subjects.length - shown.length} more subjects are in the CSV export.`, MARGIN, 8, { color: muted });
      y -= 6;
    }
  }

  // ── Most productive hours and weekdays ───────────────────────────────────
  const hours = Array.from({ length: 24 }, (_, h) => ({ label: h % 3 === 0 ? hourLabel(h) : "", value: (data.by_hour.find((x) => x.hour === h)?.seconds ?? 0) / 60 }));
  const top = data.by_hour.filter((h) => h.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 3);
  heading("Most productive hours", top.length ? `busiest: ${top.map((h) => `${hourLabel(h.hour)}–${hourLabel((h.hour + 1) % 24)}`).join(", ")}` : undefined);
  barChart(hours, 100, 3);

  heading("Day of week");
  barChart(
    WEEKDAYS.map((w, i) => ({ label: w, value: (data.by_weekday.find((x) => x.weekday === i + 1)?.seconds ?? 0) / 60 })),
    100,
    1,
  );

  // ── Timers ───────────────────────────────────────────────────────────────
  if (data.by_mode.length) {
    heading("Focus sessions by timer");
    table(
      ["Timer", "Focus time", "Sessions"],
      data.by_mode.map((m) => [modeLabel(m.mode), formatDuration(m.seconds), String(m.sessions)]),
    );
  }

  // ── Log ──────────────────────────────────────────────────────────────────
  const longRange = data.daily.length > 92;
  const logRows = (longRange ? bucketize(data.daily, "month") : data.daily.map((d) => ({ label: input.formatDay(d.day), seconds: d.seconds, sessions: d.sessions })))
    .filter((r) => r.seconds > 0 || r.sessions > 0)
    .map((r) => [r.label, formatDuration(r.seconds), String(r.sessions)]);
  heading(longRange ? "Monthly log" : "Daily log", longRange ? undefined : "days without focus time are left out");
  if (logRows.length) table([longRange ? "Month" : "Date", "Focus time", "Sessions"], logRows);
  else text("No focus sessions in this range.", MARGIN, 9, { color: muted });

  // ── Footer on every page ─────────────────────────────────────────────────
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = clean(`Pulsera study report · ${input.formatDay(data.from)} – ${input.formatDay(data.to)} · Page ${i + 1} of ${pages.length}`);
    const w = regular.widthOfTextAtSize(label, 7.5);
    p.drawText(label, { x: (A4.width - w) / 2, y: MARGIN / 2, size: 7.5, font: regular, color: muted });
  });

  return pdf.save();

  // ── Drawing helpers (hoisted) ────────────────────────────────────────────
  /** Bars in minutes; a label is drawn on every `labelEvery`-th point and may use that much width. */
  function barChart(points: { label: string; value: number }[], height: number, labelEvery: number) {
    ensure(height + 30);
    const max = Math.max(...points.map((p) => p.value), 0);
    const axisW = 34;
    const chartX = MARGIN + axisW;
    const chartW = CONTENT - axisW;
    const base = y - height;
    if (max === 0) {
      page.drawRectangle({ x: chartX, y: base, width: chartW, height, color: rgb(0.98, 0.98, 0.98), borderColor: line, borderWidth: 0.5 });
      y = base + height / 2 - 4;
      text("No focus time in this range", chartX + chartW / 2 - 55, 9, { color: muted });
      y = base - 14;
      return;
    }
    const { step, label: axisLabel } = axisScale(max);
    const top = Math.ceil(max / step) * step;
    for (let v = 0; v <= top + 0.001; v += step) {
      const gy = base + (v / top) * height;
      page.drawLine({ start: { x: chartX, y: gy }, end: { x: chartX + chartW, y: gy }, thickness: 0.4, color: line });
      const label = axisLabel(v);
      page.drawText(label, { x: chartX - 6 - regular.widthOfTextAtSize(label, 7), y: gy - 2.5, size: 7, font: regular, color: muted });
    }
    const slot = chartW / points.length;
    const barW = Math.max(1.5, Math.min(slot * 0.7, 28));
    const every = Math.max(1, labelEvery);
    points.forEach((p, i) => {
      const x = chartX + i * slot + (slot - barW) / 2;
      const h = (p.value / top) * height;
      if (h > 0) page.drawRectangle({ x, y: base, width: barW, height: Math.max(h, 0.8), color: brand });
      if (p.label && i % every === 0) {
        const label = fit(p.label, slot * every - 4, 7);
        page.drawText(label, { x: chartX + i * slot + slot / 2 - regular.widthOfTextAtSize(label, 7) / 2, y: base - 10, size: 7, font: regular, color: muted });
      }
    });
    y = base - 22;
  }

  function table(header: string[], rows: string[][]) {
    const colX = [MARGIN, MARGIN + CONTENT * 0.55, MARGIN + CONTENT];
    function headerRow() {
      ensure(20);
      text(header[0], colX[0], 8.5, { font: bold, color: muted });
      rightText(header[1], colX[1] + 60, 8.5, { font: bold, color: muted });
      rightText(header[2], colX[2], 8.5, { font: bold, color: muted });
      y -= 6;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + CONTENT, y }, thickness: 0.5, color: line });
      y -= 12;
    }
    headerRow();
    for (const row of rows) {
      if (y - 14 < MARGIN + 24) {
        newPage();
        headerRow();
      }
      text(fit(row[0], CONTENT * 0.5, 9), colX[0], 9);
      rightText(row[1], colX[1] + 60, 9);
      rightText(row[2], colX[2], 9);
      y -= 14;
    }
  }
}

/**
 * Grid lines for a chart in minutes: whole minutes below two hours, otherwise
 * steps of at least half an hour labelled in hours, so labels never repeat.
 */
export function axisScale(maxMinutes: number): { step: number; label: (minutes: number) => string } {
  if (maxMinutes >= 120) {
    const hours = Math.max(0.5, niceStep(maxMinutes / 60));
    return { step: hours * 60, label: (m) => `${Number((m / 60).toFixed(1))}h` };
  }
  return { step: Math.max(1, niceStep(maxMinutes)), label: (m) => `${Math.round(m)}m` };
}

/** A round grid step (1, 2, 5 × 10ⁿ) that gives about four lines. */
export function niceStep(max: number): number {
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
}
