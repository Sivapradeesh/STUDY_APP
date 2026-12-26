"use client";

import { Laptop, Moon, Sun } from "lucide-react";

import { features } from "@/config/features";
import { FocusSettings } from "@/features/focus/focus-settings";
import { useAppTheme, type ThemeChoice } from "@/hooks/use-app-theme";
import { cn } from "@/lib/utils";
import { SettingsCard } from "./settings-card";

const THEMES: { value: ThemeChoice; label: string; icon: typeof Sun; preview: string }[] = [
  { value: "system", label: "Match device", icon: Laptop, preview: "bg-[linear-gradient(135deg,#f7fafa_50%,#141a1f_50%)]" },
  { value: "light", label: "Light", icon: Sun, preview: "bg-[#f7fafa]" },
  { value: "dark", label: "Dark", icon: Moon, preview: "bg-[#141a1f]" },
];

export function PreferencesSettings() {
  const { theme, setTheme } = useAppTheme();

  return (
    <div className="space-y-6">
      <SettingsCard title="Appearance" description="Saved to your account, so it follows you to other devices.">
        <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
          {THEMES.map(({ value, label, icon: Icon, preview }) => {
            const selected = theme === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(value)}
                className={cn(
                  "overflow-hidden rounded-xl border text-left transition focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  selected ? "border-primary ring-2 ring-primary/30" : "hover:border-foreground/20",
                )}
              >
                <span className={cn("block h-16 border-b", preview)} aria-hidden />
                <span className="flex items-center gap-2 px-3 py-2.5 text-sm font-medium">
                  <Icon className="size-4 text-muted-foreground" aria-hidden /> {label}
                </span>
              </button>
            );
          })}
        </div>
      </SettingsCard>
      {features.focus && (
        <SettingsCard title="Focus timer" description="Session lengths, sounds and notifications for the Focus Room.">
          <FocusSettings />
        </SettingsCard>
      )}
    </div>
  );
}
