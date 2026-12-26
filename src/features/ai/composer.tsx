"use client";

import {
  BookOpenText,
  CalendarRange,
  FileQuestion,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  ListChecks,
  ListTree,
  MessageSquare,
  NotebookText,
  Paperclip,
  ScrollText,
  Sparkles,
  Square,
  Upload,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { Selection } from "@/lib/ai/context";
import { AI_TOOL_LIST, AI_TOOLS, DIFFICULTIES, type AiToolId, type Difficulty } from "@/lib/ai/tools";
import { addDaysToKey } from "@/lib/utilities/dates";
import { cn } from "@/lib/utils";

import { MaterialPicker, selectionCount, useSelectionLabel } from "./material-picker";

const ICONS: Record<AiToolId, LucideIcon> = {
  chat: MessageSquare,
  explain: Lightbulb,
  summarize: ScrollText,
  short_notes: Zap,
  detailed_notes: BookOpenText,
  revision_notes: NotebookText,
  important_questions: FileQuestion,
  mcq: ListChecks,
  flashcards: Layers,
  practice_test: ListTree,
  study_plan: CalendarRange,
  explain_image: ImageIcon,
};

export type ComposerRequest = {
  tool: AiToolId;
  message: string;
  topic: string;
  count: number | null;
  difficulty: Difficulty;
  plan: { startDate: string; endDate: string; minutesPerDay: number } | null;
  image: File | null;
};

export function Composer({
  tool,
  onToolChange,
  selection,
  onSelectionChange,
  today,
  busy,
  onRun,
  onStop,
}: {
  tool: AiToolId;
  onToolChange: (tool: AiToolId) => void;
  selection: Selection;
  onSelectionChange: (s: Selection) => void;
  today: string;
  busy: boolean;
  onRun: (request: ComposerRequest) => void;
  onStop: () => void;
}) {
  const def = AI_TOOLS[tool];
  const [message, setMessage] = useState("");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState<number | null>(def.counts?.[1] ?? null);
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDaysToKey(today, 13));
  const [minutes, setMinutes] = useState(60);
  const [image, setImage] = useState<File | null>(null);
  const [picking, setPicking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const materialLabel = useSelectionLabel(selection);
  const hasMaterial = selectionCount(selection) > 0 || !!selection.subjectId;

  const missing =
    tool === "chat"
      ? !message.trim()
      : def.needs === "topic"
        ? !topic.trim()
        : def.needs === "material"
          ? !hasMaterial
          : def.needs === "topic-or-material"
            ? !topic.trim() && !hasMaterial
            : def.needs === "image"
              ? !image
              : false;
  const planInvalid = tool === "study_plan" && (!startDate || !endDate || endDate < startDate || endDate > addDaysToKey(startDate, 120));

  function selectTool(next: AiToolId) {
    onToolChange(next);
    setCount(AI_TOOLS[next].counts?.[1] ?? null);
  }

  function run() {
    if (missing || planInvalid || busy) return;
    onRun({
      tool,
      message: message.trim(),
      topic: topic.trim(),
      count,
      difficulty,
      plan: tool === "study_plan" ? { startDate, endDate, minutesPerDay: minutes } : null,
      image,
    });
  }

  const hint =
    def.needs === "material"
      ? "Pick a PDF, notes, a folder or a subject to work from."
      : def.needs === "topic-or-material"
        ? "Pick study material, type a topic, or both."
        : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">What would you like to do?</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" role="radiogroup" aria-label="AI tool">
          {AI_TOOL_LIST.map((t) => {
            const Icon = ICONS[t.id];
            const active = t.id === tool;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => selectTool(t.id)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent",
                  active && "border-primary bg-primary/10 ring-1 ring-primary/40",
                )}
              >
                <Icon className={cn("mt-0.5 size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t.label}</span>
                  <span className="block text-xs text-muted-foreground">{t.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
        {def.needs !== "image" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
              <Paperclip />
              {materialLabel ?? "Add study material"}
            </Button>
            {materialLabel && (
              <Button variant="ghost" size="icon" className="size-8" onClick={() => onSelectionChange({ subjectId: null, folderIds: [], documentIds: [], noteIds: [] })} aria-label="Remove study material">
                <X />
              </Button>
            )}
            {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
          </div>
        )}

        {tool === "chat" ? (
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                run();
              }
            }}
            placeholder={hasMaterial ? "Ask about your material…" : "Ask anything about your studies…"}
            rows={3}
            maxLength={8000}
            aria-label="Your question"
          />
        ) : (
          def.topicLabel && (
            <div className="grid gap-2">
              <Label htmlFor="ai-topic">{def.topicLabel}</Label>
              <Input
                id="ai-topic"
                value={topic}
                maxLength={300}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && run()}
                placeholder={def.topicPlaceholder}
              />
            </div>
          )
        )}

        {def.needs === "image" && (
          <div className="grid gap-2">
            <Label>Image</Label>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Choose an image"
              onChange={(e) => {
                setImage(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload />
                {image ? "Choose another image" : "Choose or take a photo"}
              </Button>
              {image && <span className="truncate text-sm text-muted-foreground">{image.name}</span>}
            </div>
            <p className="text-xs text-muted-foreground">The image is resized on your device and used for this answer only. It isn&apos;t stored.</p>
          </div>
        )}

        {(def.counts || tool === "mcq" || tool === "practice_test") && (
          <div className="flex flex-wrap gap-4">
            {def.counts && (
              <div className="grid gap-2">
                <Label htmlFor="ai-count">How many</Label>
                <Select value={String(count ?? def.counts[0])} onValueChange={(v) => setCount(Number(v))}>
                  <SelectTrigger id="ai-count" className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {def.counts.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {(tool === "mcq" || tool === "practice_test") && (
              <div className="grid gap-2">
                <Label htmlFor="ai-difficulty">Difficulty</Label>
                <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                  <SelectTrigger id="ai-difficulty" className="w-32 capitalize">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIFFICULTIES.map((d) => (
                      <SelectItem key={d} value={d} className="capitalize">
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

        {tool === "study_plan" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="plan-start">From</Label>
              <Input id="plan-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="plan-end">Until (exam day)</Label>
              <Input id="plan-end" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="plan-minutes">Minutes per day</Label>
              <Input id="plan-minutes" type="number" min={15} max={600} step={15} value={minutes} onChange={(e) => setMinutes(Math.min(600, Math.max(15, Number(e.target.value) || 60)))} />
            </div>
            {planInvalid && <p className="text-xs text-destructive sm:col-span-3">Choose an end date on or after the start, within 120 days.</p>}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {busy ? (
            <Button variant="outline" onClick={onStop}>
              <Square />
              Stop
            </Button>
          ) : null}
          <Button onClick={run} disabled={missing || planInvalid || busy}>
            {busy ? <Spinner /> : <Sparkles />}
            {tool === "chat" ? "Ask" : def.output === "structured" ? `Create ${def.label.toLowerCase()}` : def.label}
          </Button>
        </div>
      </div>

      <MaterialPicker open={picking} onOpenChange={setPicking} value={selection} onChange={onSelectionChange} />
    </div>
  );
}
