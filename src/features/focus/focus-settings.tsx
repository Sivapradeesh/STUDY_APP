"use client";

import { Bell, BellOff, Play } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { usePreferences, useUpdatePreferences } from "@/hooks/use-profile";
import type { Preferences } from "@/services/profile";
import type { TablesUpdate } from "@/types/database";
import { playCompletion, unlockAudio, type AmbientSound, type CompletionSound } from "./sounds";

export const AMBIENT_OPTIONS: { value: AmbientSound; label: string }[] = [
  { value: "none", label: "Off" },
  { value: "rain", label: "Rain" },
  { value: "white", label: "White noise" },
  { value: "pink", label: "Pink noise" },
  { value: "brown", label: "Brown noise" },
];

const COMPLETION_OPTIONS: { value: CompletionSound; label: string }[] = [
  { value: "chime", label: "Chime" },
  { value: "bell", label: "Bell" },
  { value: "soft", label: "Soft" },
  { value: "none", label: "No sound" },
];

type NumberField = "focus_minutes" | "short_break_minutes" | "long_break_minutes" | "long_break_interval" | "streak_threshold_minutes";

const NUMBER_FIELDS: { key: NumberField; label: string; min: number; max: number; suffix: string }[] = [
  { key: "focus_minutes", label: "Focus", min: 1, max: 240, suffix: "min" },
  { key: "short_break_minutes", label: "Short break", min: 1, max: 60, suffix: "min" },
  { key: "long_break_minutes", label: "Long break", min: 1, max: 120, suffix: "min" },
  { key: "long_break_interval", label: "Long break after", min: 1, max: 12, suffix: "sessions" },
];

/** Saves a number when the field loses focus, clamped to the database limits. */
function NumberSetting({
  id,
  label,
  value,
  min,
  max,
  suffix,
  onSave,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onSave: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const parsed = Number.parseInt(draft, 10);
    setDraft(null);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    if (clamped !== value) onSave(clamped);
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={draft ?? String(value)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          className="w-24"
        />
        <span className="text-sm text-muted-foreground">{suffix}</span>
      </div>
    </div>
  );
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-0.5">
        <Label htmlFor={id}>{label}</Label>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

type PermissionState = NotificationPermission | "unsupported";

function subscribePermission(onChange: () => void) {
  // There is no permission-change event everywhere; refresh when the tab regains focus.
  window.addEventListener("focus", onChange);
  return () => window.removeEventListener("focus", onChange);
}

function useNotificationPermission(): [PermissionState, () => void] {
  const [, force] = useState(0);
  const permission = useSyncExternalStore<PermissionState>(
    subscribePermission,
    () => ("Notification" in window ? Notification.permission : "unsupported"),
    () => "default",
  );
  return [permission, () => force((n) => n + 1)];
}

function NotificationPermission() {
  const [permission, refresh] = useNotificationPermission();
  if (permission === "unsupported") {
    return <p className="text-sm text-muted-foreground">This browser doesn&apos;t support notifications. On iPhone, add Pulsera to your Home Screen first.</p>;
  }
  if (permission === "granted") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Bell className="size-4 text-primary" /> Notifications are allowed on this device.
      </p>
    );
  }
  if (permission === "denied") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <BellOff className="size-4" /> Notifications are blocked. Allow them in your browser&apos;s site settings.
      </p>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        const result = await Notification.requestPermission();
        refresh();
        if (result === "granted") toast.success("Notifications turned on for this device.");
      }}
    >
      <Bell /> Allow notifications on this device
    </Button>
  );
}

/** Timer, sound and notification preferences. Each change is saved straight away. */
export function FocusSettings() {
  const { data: prefs, isPending, isError, refetch } = usePreferences();
  const update = useUpdatePreferences();

  if (isPending) return <Skeleton className="h-96 rounded-xl" />;
  if (isError || !prefs) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        Your settings couldn&apos;t be loaded.
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const save = (patch: TablesUpdate<"user_preferences">) => update.mutate(patch);

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <h3 className="text-sm font-semibold">Timer</h3>
        <div className="grid grid-cols-2 gap-4">
          {NUMBER_FIELDS.map((field) => (
            <NumberSetting
              key={field.key}
              id={`pref-${field.key}`}
              label={field.label}
              value={prefs[field.key] as number}
              min={field.min}
              max={field.max}
              suffix={field.suffix}
              onSave={(value) => save({ [field.key]: value })}
            />
          ))}
        </div>
        <SwitchRow
          id="pref-auto-breaks"
          label="Start breaks automatically"
          checked={prefs.auto_start_breaks}
          onChange={(v) => save({ auto_start_breaks: v })}
        />
        <SwitchRow
          id="pref-auto-focus"
          label="Start the next focus session automatically"
          checked={prefs.auto_start_focus}
          onChange={(v) => save({ auto_start_focus: v })}
        />
        <NumberSetting
          id="pref-streak"
          label="A day counts towards your streak after"
          value={prefs.streak_threshold_minutes}
          min={1}
          max={600}
          suffix="minutes of focus"
          onSave={(value) => save({ streak_threshold_minutes: value })}
        />
      </section>

      <Separator />

      <section className="space-y-4">
        <h3 className="text-sm font-semibold">Sound and vibration</h3>
        <SwitchRow id="pref-sound" label="Sounds" checked={prefs.sound_enabled} onChange={(v) => save({ sound_enabled: v })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pref-completion">When a session ends</Label>
            <div className="flex gap-2">
              <Select
                value={prefs.completion_sound}
                onValueChange={(v) => save({ completion_sound: v })}
                disabled={!prefs.sound_enabled}
              >
                <SelectTrigger id="pref-completion" className="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMPLETION_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Play the selected sound"
                disabled={!prefs.sound_enabled || prefs.completion_sound === "none"}
                onClick={() => {
                  unlockAudio();
                  playCompletion(prefs.completion_sound as CompletionSound, prefs.sound_volume);
                }}
              >
                <Play />
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-ambient">Background sound during focus</Label>
            <Select value={prefs.ambient_sound} onValueChange={(v) => save({ ambient_sound: v })} disabled={!prefs.sound_enabled}>
              <SelectTrigger id="pref-ambient" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AMBIENT_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <VolumeSetting prefs={prefs} onSave={(v) => save({ sound_volume: v })} />
        <SwitchRow
          id="pref-haptics"
          label="Vibrate when a session ends"
          description="On phones that support it."
          checked={prefs.haptics_enabled}
          onChange={(v) => save({ haptics_enabled: v })}
        />
      </section>

      <Separator />

      <section className="space-y-4">
        <h3 className="text-sm font-semibold">Notifications</h3>
        <SwitchRow
          id="pref-notify-complete"
          label="When a focus session ends"
          checked={prefs.notify_session_complete}
          onChange={(v) => save({ notify_session_complete: v })}
        />
        <SwitchRow
          id="pref-notify-break"
          label="When a break is over"
          checked={prefs.notify_break_reminders}
          onChange={(v) => save({ notify_break_reminders: v })}
        />
        <NotificationPermission />
        <p className="text-xs text-muted-foreground">
          Browsers slow down timers in background tabs, so an alert can arrive up to a minute late while Pulsera is
          hidden. The time recorded is always exact.
        </p>
      </section>
    </div>
  );
}

function VolumeSetting({ prefs, onSave }: { prefs: Preferences; onSave: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? prefs.sound_volume;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label id="pref-volume-label">Volume</Label>
        <span className="text-sm text-muted-foreground">{Math.round(value * 100)}%</span>
      </div>
      <Slider
        aria-labelledby="pref-volume-label"
        min={0}
        max={1}
        step={0.05}
        value={[value]}
        disabled={!prefs.sound_enabled}
        onValueChange={([v]) => setDraft(v)}
        onValueCommit={([v]) => {
          setDraft(null);
          onSave(v);
        }}
      />
    </div>
  );
}
