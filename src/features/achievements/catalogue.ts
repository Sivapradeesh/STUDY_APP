import {
  Award,
  BookOpenCheck,
  CalendarCheck,
  Clock,
  Crown,
  FileText,
  Flame,
  Layers,
  Library,
  ListChecks,
  Moon,
  NotebookPen,
  NotebookText,
  Repeat,
  Sunrise,
  Target,
  Timer,
  Trophy,
  type LucideIcon,
} from "lucide-react";

/**
 * Display text for the achievements and daily challenges that the database
 * computes (refresh_achievements / refresh_daily_challenges). Progress always
 * comes from the user's real activity; nothing here is a sample value.
 */

export type AchievementGroup = "Focus" | "Streaks" | "Notes and files" | "Revision" | "Planning";

type AchievementInfo = {
  title: string;
  description: string;
  icon: LucideIcon;
  group: AchievementGroup;
  /** How progress is shown: focus progress is stored in minutes. */
  unit?: "minutes" | "days";
};

export const ACHIEVEMENTS: Record<string, AchievementInfo> = {
  first_focus: { title: "First focus", description: "Finish your first focus session.", icon: Timer, group: "Focus" },
  focus_10h: { title: "10 hours of focus", description: "Spend 10 hours in focus sessions.", icon: Clock, group: "Focus", unit: "minutes" },
  focus_50h: { title: "50 hours of focus", description: "Spend 50 hours in focus sessions.", icon: Clock, group: "Focus", unit: "minutes" },
  focus_100h: { title: "100 hours of focus", description: "Spend 100 hours in focus sessions.", icon: Crown, group: "Focus", unit: "minutes" },
  pomodoro_25: { title: "25 Pomodoros", description: "Complete 25 Pomodoro sessions.", icon: Repeat, group: "Focus" },
  early_bird: { title: "Early bird", description: "Focus for at least 15 minutes before 7 am.", icon: Sunrise, group: "Focus" },
  night_owl: { title: "Night owl", description: "Focus for at least 15 minutes after 10 pm.", icon: Moon, group: "Focus" },
  streak_3: { title: "3-day streak", description: "Reach your daily streak target 3 days in a row.", icon: Flame, group: "Streaks", unit: "days" },
  streak_7: { title: "7-day streak", description: "Reach your daily streak target 7 days in a row.", icon: Flame, group: "Streaks", unit: "days" },
  streak_30: { title: "30-day streak", description: "Reach your daily streak target 30 days in a row.", icon: Flame, group: "Streaks", unit: "days" },
  first_note: { title: "First note", description: "Write your first note.", icon: NotebookPen, group: "Notes and files" },
  notes_25: { title: "25 notes", description: "Keep 25 notes.", icon: NotebookPen, group: "Notes and files" },
  first_document: { title: "First document", description: "Add a file to Documents.", icon: FileText, group: "Notes and files" },
  library_50: { title: "Library of 50", description: "Keep 50 documents.", icon: Library, group: "Notes and files" },
  first_deck: { title: "First deck", description: "Create a flashcard deck.", icon: Layers, group: "Revision" },
  reviews_100: { title: "100 reviews", description: "Review 100 flashcards.", icon: BookOpenCheck, group: "Revision" },
  reviews_1000: { title: "1,000 reviews", description: "Review 1,000 flashcards.", icon: BookOpenCheck, group: "Revision" },
  first_test: { title: "First test", description: "Finish a practice test.", icon: ListChecks, group: "Revision" },
  perfect_test: { title: "Full marks", description: "Score 100% on a practice test.", icon: Award, group: "Revision" },
  tasks_10: { title: "10 tasks done", description: "Complete 10 planner tasks.", icon: CalendarCheck, group: "Planning" },
  tasks_50: { title: "50 tasks done", description: "Complete 50 planner tasks.", icon: CalendarCheck, group: "Planning" },
  journal_7: { title: "Reflective", description: "Write 7 journal entries.", icon: NotebookText, group: "Planning" },
  challenges_10: { title: "Challenger", description: "Complete 10 daily challenges.", icon: Trophy, group: "Planning" },
};

export const ACHIEVEMENT_GROUPS: AchievementGroup[] = ["Focus", "Streaks", "Notes and files", "Revision", "Planning"];

export function achievementInfo(code: string): AchievementInfo {
  return ACHIEVEMENTS[code] ?? { title: code.replace(/_/g, " "), description: "", icon: Trophy, group: "Planning" };
}

/** "6.5 of 10 h", "2 of 3 days", "40 of 100". */
export function formatProgress(code: string, progress: number, target: number): string {
  const shown = Math.min(progress, target);
  const unit = achievementInfo(code).unit;
  if (unit === "minutes") {
    const hours = (n: number) => (n / 60).toLocaleString(undefined, { maximumFractionDigits: 1 });
    return `${hours(shown)} of ${hours(target)} h`;
  }
  if (unit === "days") return `${shown} of ${target} days`;
  return `${shown.toLocaleString()} of ${target.toLocaleString()}`;
}

type ChallengeInfo = { title: (target: number) => string; href: string; icon: LucideIcon; unit?: string };

export const CHALLENGES: Record<string, ChallengeInfo> = {
  focus_minutes: { title: (t) => `Focus for ${t} minutes`, href: "/focus", icon: Timer, unit: "min" },
  focus_sessions: { title: (t) => `Finish ${t} focus sessions`, href: "/focus", icon: Target },
  review_cards: { title: (t) => `Review ${t} flashcards`, href: "/flashcards/study", icon: Layers },
  complete_tasks: { title: (t) => `Complete ${t} tasks`, href: "/planner", icon: CalendarCheck },
  write_journal: { title: () => "Write in your journal", href: "/journal", icon: NotebookText },
  add_note: { title: () => "Write a new note", href: "/notes", icon: NotebookPen },
};

export function challengeInfo(code: string): ChallengeInfo {
  return CHALLENGES[code] ?? { title: () => code.replace(/_/g, " "), href: "/dashboard", icon: Target };
}
