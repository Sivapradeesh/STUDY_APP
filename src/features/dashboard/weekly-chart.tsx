"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatDayKey, weekdayShort } from "@/lib/utilities/dates";
import { formatDuration, pluralize } from "@/lib/utilities/format";
import type { DailyStat } from "@/services/stats";

type Point = { day: string; label: string; minutes: number; sessions: number; isToday: boolean };

const minutesLabel = (minutes: number) => formatDuration(minutes * 60);

/** A clean tick step so the axis reads 0 / 15 / 30… or 0 / 1h / 2h… */
function tickStep(peak: number) {
  if (peak <= 60) return 15;
  if (peak <= 120) return 30;
  if (peak <= 300) return 60;
  if (peak <= 600) return 120;
  return 240;
}

function ChartTooltip({ active, payload, goalMinutes }: TooltipContentProps & { goalMinutes: number }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as Point;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lift">
      <div className="flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full bg-chart-1" aria-hidden />
        <span className="text-sm font-semibold">{minutesLabel(point.minutes)}</span>
      </div>
      <p className="mt-0.5 text-muted-foreground">{formatDayKey(point.day, { weekday: "long", day: "numeric", month: "short" })}</p>
      <p className="text-muted-foreground">
        {pluralize(point.sessions, "session")}
        {goalMinutes > 0 && ` · goal ${minutesLabel(goalMinutes)}`}
      </p>
    </div>
  );
}

export function WeeklyChart({ daily, today, goalMinutes }: { daily: DailyStat[]; today: string; goalMinutes: number }) {
  const [view, setView] = useState<"chart" | "table">("chart");

  const data: Point[] = daily.map((d) => ({
    day: d.day,
    label: d.day === today ? "Today" : weekdayShort(d.day),
    minutes: Math.round(d.seconds / 60),
    sessions: d.sessions,
    isToday: d.day === today,
  }));
  const peak = Math.max(goalMinutes, ...data.map((d) => d.minutes), 1);
  const step = tickStep(peak);
  const top = Math.ceil(peak / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const tick = (v: number) => (step >= 60 ? `${v / 60}h` : `${v}m`);
  const weekTotal = data.reduce((sum, d) => sum + d.minutes, 0);
  const todayIndex = data.findIndex((d) => d.isToday);

  return (
    <section aria-labelledby="weekly-heading" className="rounded-2xl border bg-card p-5 shadow-soft">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="weekly-heading" className="font-semibold">
            Focus time, last 7 days
          </h2>
          <p className="text-sm text-muted-foreground">{minutesLabel(weekTotal)} in total</p>
        </div>
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={view}
          onValueChange={(v) => v && setView(v as "chart" | "table")}
          aria-label="Show as"
        >
          <ToggleGroupItem value="chart">Chart</ToggleGroupItem>
          <ToggleGroupItem value="table">Table</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {view === "chart" ? (
        <figure aria-label={`Focus minutes per day for the last 7 days, ${minutesLabel(weekTotal)} in total`} className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 18, right: goalMinutes > 0 ? 64 : 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              />
              <YAxis
                ticks={ticks}
                domain={[0, top]}
                tickFormatter={tick}
                tickLine={false}
                axisLine={false}
                width={36}
                tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", fillOpacity: 0.7 }}
                content={(props) => <ChartTooltip {...props} goalMinutes={goalMinutes} />}
              />
              <Bar
                dataKey="minutes"
                fill="var(--color-chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                activeBar={{ fillOpacity: 0.8 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="minutes"
                  content={(props) => {
                    const { x, y, width, value, index } = props;
                    if (index !== todayIndex || !value) return null;
                    return (
                      <text
                        x={Number(x) + Number(width) / 2}
                        y={Number(y) - 6}
                        textAnchor="middle"
                        className="fill-foreground text-[11px] font-medium"
                      >
                        {minutesLabel(Number(value))}
                      </text>
                    );
                  }}
                />
              </Bar>
              {goalMinutes > 0 && (
                <ReferenceLine
                  y={goalMinutes}
                  stroke="var(--muted-foreground)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{ value: `Goal ${minutesLabel(goalMinutes)}`, position: "right", fill: "var(--muted-foreground)", fontSize: 12 }}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Day</TableHead>
              <TableHead className="text-right">Focus time</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
              {goalMinutes > 0 && <TableHead className="text-right">Goal</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((d) => (
              <TableRow key={d.day}>
                <TableCell>{d.isToday ? "Today" : formatDayKey(d.day, { weekday: "short", day: "numeric", month: "short" })}</TableCell>
                <TableCell className="text-right tabular">{minutesLabel(d.minutes)}</TableCell>
                <TableCell className="text-right tabular">{d.sessions}</TableCell>
                {goalMinutes > 0 && (
                  <TableCell className="text-right text-muted-foreground">
                    {d.minutes >= goalMinutes ? "Reached" : `${minutesLabel(goalMinutes - d.minutes)} short`}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
