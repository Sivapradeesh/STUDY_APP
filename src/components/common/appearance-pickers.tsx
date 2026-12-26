"use client";

import { Check } from "lucide-react";

import {
  SUBJECT_COLOR_KEYS,
  SUBJECT_COLORS,
  SUBJECT_ICON_KEYS,
  SUBJECT_ICONS,
  subjectColor,
  type SubjectColor,
} from "@/config/subject-appearance";
import { cn } from "@/lib/utils";

export function ColorPicker({
  value,
  onChange,
  allowNone = false,
}: {
  value: string | null;
  onChange: (color: SubjectColor | null) => void;
  allowNone?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
      {allowNone && (
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          aria-label="No colour"
          onClick={() => onChange(null)}
          className={cn(
            "flex size-7 items-center justify-center rounded-full border-2 border-dashed text-muted-foreground transition",
            value === null ? "ring-2 ring-ring ring-offset-2 ring-offset-background" : "hover:scale-110",
          )}
        />
      )}
      {SUBJECT_COLOR_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          aria-label={SUBJECT_COLORS[key].label}
          title={SUBJECT_COLORS[key].label}
          onClick={() => onChange(key)}
          className={cn(
            "flex size-7 items-center justify-center rounded-full text-white transition",
            SUBJECT_COLORS[key].swatch,
            value === key ? "ring-2 ring-ring ring-offset-2 ring-offset-background" : "hover:scale-110",
          )}
        >
          {value === key && <Check className="size-4" />}
        </button>
      ))}
    </div>
  );
}

export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (icon: string) => void }) {
  const tone = subjectColor(color);
  return (
    <div role="radiogroup" aria-label="Icon" className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
      {SUBJECT_ICON_KEYS.map((key) => {
        const { icon: Icon, label } = SUBJECT_ICONS[key];
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            onClick={() => onChange(key)}
            className={cn(
              "flex aspect-square items-center justify-center rounded-lg border transition-colors",
              selected ? cn(tone.soft, tone.text, tone.border) : "border-transparent text-muted-foreground hover:bg-muted",
            )}
          >
            <Icon className="size-4.5" />
          </button>
        );
      })}
    </div>
  );
}
