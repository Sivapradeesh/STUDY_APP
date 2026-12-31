"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { TimeZoneSelect } from "@/components/common/time-zone-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUserId } from "@/features/auth/auth-provider";
import { qk } from "@/lib/query-keys";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { setOverallGoal } from "@/services/goals";
import { updateProfile, type Profile } from "@/services/profile";
import {
  parseStudyHours,
  profileSchema,
  STUDY_HOUR_OPTIONS,
  toProfileUpdate,
  type ProfileFormValues,
} from "./profile-schema";

type ProfileFormProps = {
  profile: Profile;
  /** The goal currently saved (0 = none). */
  dailyGoalMinutes: number;
  /** Weekly and monthly goals currently saved (0 = none). */
  weeklyGoalMinutes?: number;
  monthlyGoalMinutes?: number;
  /** Pre-filled goal when none is saved yet (onboarding). */
  suggestedGoalMinutes?: number;
  /** Fills the time zone from this device when the profile still has the default. */
  defaultTimeZone?: string;
  submitLabel: string;
  markOnboarded?: boolean;
  onSaved?: () => void;
  secondaryAction?: ReactNode;
};

export function ProfileForm({
  profile,
  dailyGoalMinutes,
  weeklyGoalMinutes = 0,
  monthlyGoalMinutes = 0,
  suggestedGoalMinutes,
  defaultTimeZone,
  submitLabel,
  markOnboarded = false,
  onSaved,
  secondaryAction,
}: ProfileFormProps) {
  const userId = useUserId();
  const queryClient = useQueryClient();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: profile.full_name ?? "",
      college: profile.college ?? "",
      course: profile.course ?? "",
      department: profile.department ?? "",
      semester: profile.semester ?? "",
      study_goal: profile.study_goal ?? "",
      preferred_study_hours: parseStudyHours(profile.preferred_study_hours),
      time_zone: defaultTimeZone ?? profile.time_zone,
      daily_goal_minutes: dailyGoalMinutes || suggestedGoalMinutes || 0,
      weekly_goal_minutes: weeklyGoalMinutes,
      monthly_goal_minutes: monthlyGoalMinutes,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  async function onSubmit(values: ProfileFormValues) {
    try {
      const supabase = getSupabase();
      const updated = await updateProfile(supabase, userId, {
        ...toProfileUpdate(values),
        ...(markOnboarded ? { onboarded_at: new Date().toISOString() } : {}),
      });
      const goalChanges = [
        ["daily", values.daily_goal_minutes, dailyGoalMinutes],
        ["weekly", values.weekly_goal_minutes, weeklyGoalMinutes],
        ["monthly", values.monthly_goal_minutes, monthlyGoalMinutes],
      ] as const;
      let goalsChanged = false;
      for (const [period, next, saved] of goalChanges) {
        if (next !== saved) {
          await setOverallGoal(supabase, userId, period, next);
          goalsChanged = true;
        }
      }
      if (goalsChanged) await queryClient.invalidateQueries({ queryKey: qk.goals });
      queryClient.setQueryData(qk.profile, updated);
      form.reset(values);
      toast.success(markOnboarded ? "You're all set" : "Profile saved");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-8">
      <FieldSet>
        <FieldLegend>About you</FieldLegend>
        <FieldGroup>
          <Field data-invalid={!!errors.full_name}>
            <FieldLabel htmlFor="full_name">Full name</FieldLabel>
            <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...form.register("full_name")} />
            <FieldError errors={[errors.full_name]} />
          </Field>
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>Your studies</FieldLegend>
        <FieldDescription>Used to personalise your workspace. All optional.</FieldDescription>
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.college} className="sm:col-span-2">
            <FieldLabel htmlFor="college">College or university</FieldLabel>
            <Input id="college" autoComplete="organization" aria-invalid={!!errors.college} {...form.register("college")} />
            <FieldError errors={[errors.college]} />
          </Field>
          <Field data-invalid={!!errors.course}>
            <FieldLabel htmlFor="course">Course</FieldLabel>
            <Input id="course" placeholder="e.g. MCA" aria-invalid={!!errors.course} {...form.register("course")} />
            <FieldError errors={[errors.course]} />
          </Field>
          <Field data-invalid={!!errors.department}>
            <FieldLabel htmlFor="department">Department</FieldLabel>
            <Input id="department" placeholder="e.g. Computer Applications" aria-invalid={!!errors.department} {...form.register("department")} />
            <FieldError errors={[errors.department]} />
          </Field>
          <Field data-invalid={!!errors.semester}>
            <FieldLabel htmlFor="semester">Semester or year</FieldLabel>
            <Input id="semester" placeholder="e.g. Semester 4" aria-invalid={!!errors.semester} {...form.register("semester")} />
            <FieldError errors={[errors.semester]} />
          </Field>
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>Your goals</FieldLegend>
        <FieldGroup>
          <Field data-invalid={!!errors.study_goal}>
            <FieldLabel htmlFor="study_goal">What are you working towards?</FieldLabel>
            <Textarea
              id="study_goal"
              rows={2}
              placeholder="e.g. Clear my semester exams with distinction"
              aria-invalid={!!errors.study_goal}
              {...form.register("study_goal")}
            />
            <FieldError errors={[errors.study_goal]} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ["daily_goal_minutes", "Daily focus goal", 1440, "Shown on your dashboard."],
                ["weekly_goal_minutes", "Weekly focus goal", 10080, "Tracked in Analytics."],
                ["monthly_goal_minutes", "Monthly focus goal", 20000, "Tracked in Analytics."],
              ] as const
            ).map(([name, label, max, hint]) => (
              <Field key={name} data-invalid={!!errors[name]}>
                <FieldLabel htmlFor={name}>{label} (minutes)</FieldLabel>
                <Input
                  id={name}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={max}
                  step={5}
                  aria-invalid={!!errors[name]}
                  {...form.register(name, { valueAsNumber: true })}
                />
                <FieldDescription>{hint} Use 0 for no goal.</FieldDescription>
                <FieldError errors={[errors[name]]} />
              </Field>
            ))}
          </div>
          <Field>
            <FieldLabel>When do you usually study?</FieldLabel>
            <Controller
              control={form.control}
              name="preferred_study_hours"
              render={({ field }) => (
                <ToggleGroup
                  type="multiple"
                  variant="outline"
                  spacing={2}
                  value={field.value}
                  onValueChange={(value) => field.onChange(value)}
                  className="flex flex-wrap justify-start"
                >
                  {STUDY_HOUR_OPTIONS.map((option) => (
                    <ToggleGroupItem key={option.value} value={option.value} className="h-auto flex-col items-start px-3 py-2">
                      <span className="text-sm">{option.label}</span>
                      <span className="text-[11px] text-muted-foreground">{option.hint}</span>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
            />
          </Field>
          <Field data-invalid={!!errors.time_zone} className="max-w-md">
            <FieldLabel htmlFor="time_zone">Time zone</FieldLabel>
            <Controller
              control={form.control}
              name="time_zone"
              render={({ field }) => (
                <TimeZoneSelect id="time_zone" value={field.value} onChange={field.onChange} invalid={!!errors.time_zone} />
              )}
            />
            <FieldDescription>Your days, streaks and reminders follow this time zone.</FieldDescription>
            <FieldError errors={[errors.time_zone]} />
          </Field>
        </FieldGroup>
      </FieldSet>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={isSubmitting || (!markOnboarded && !isDirty)}>
          {isSubmitting && <Spinner />} {submitLabel}
        </Button>
        {secondaryAction}
      </div>
    </form>
  );
}
