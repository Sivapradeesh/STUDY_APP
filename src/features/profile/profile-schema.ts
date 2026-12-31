import { z } from "zod";

import { isValidTimeZone } from "@/lib/utilities/dates";
import type { TablesUpdate } from "@/types/database";

export const STUDY_HOUR_OPTIONS = [
  { value: "early_morning", label: "Early morning", hint: "5–8 am" },
  { value: "morning", label: "Morning", hint: "8 am–12 pm" },
  { value: "afternoon", label: "Afternoon", hint: "12–5 pm" },
  { value: "evening", label: "Evening", hint: "5–9 pm" },
  { value: "night", label: "Night", hint: "9 pm–12 am" },
  { value: "late_night", label: "Late night", hint: "12–5 am" },
] as const;

export type StudyHour = (typeof STUDY_HOUR_OPTIONS)[number]["value"];
const studyHourValues = STUDY_HOUR_OPTIONS.map((o) => o.value) as [StudyHour, ...StudyHour[]];

const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);

export const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  college: optionalText(160),
  course: optionalText(120),
  department: optionalText(120),
  semester: optionalText(40),
  study_goal: optionalText(500),
  preferred_study_hours: z.array(z.enum(studyHourValues)).max(6),
  time_zone: z.string().refine(isValidTimeZone, "Choose a valid time zone"),
  daily_goal_minutes: z
    .number({ error: "Enter a number of minutes" })
    .int("Use whole minutes")
    .min(0, "Use 0 for no goal")
    .max(1440, "A day has 1,440 minutes"),
  weekly_goal_minutes: z
    .number({ error: "Enter a number of minutes" })
    .int("Use whole minutes")
    .min(0, "Use 0 for no goal")
    .max(10080, "A week has 10,080 minutes"),
  monthly_goal_minutes: z
    .number({ error: "Enter a number of minutes" })
    .int("Use whole minutes")
    .min(0, "Use 0 for no goal")
    .max(20000, "Use at most 20,000 minutes"),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

const nullable = (value: string) => (value.trim() === "" ? null : value.trim());

export function toProfileUpdate(values: ProfileFormValues): TablesUpdate<"profiles"> {
  return {
    full_name: values.full_name.trim(),
    college: nullable(values.college),
    course: nullable(values.course),
    department: nullable(values.department),
    semester: nullable(values.semester),
    study_goal: nullable(values.study_goal),
    preferred_study_hours: values.preferred_study_hours,
    time_zone: values.time_zone,
  };
}

export function parseStudyHours(value: unknown): StudyHour[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is StudyHour => studyHourValues.includes(v as StudyHour));
}
