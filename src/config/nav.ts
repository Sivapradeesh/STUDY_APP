import {
  BookMarked,
  ChartNoAxesColumn,
  FileStack,
  FileText,
  Layers,
  LayoutDashboard,
  LibraryBig,
  ListChecks,
  Mic,
  NotebookPen,
  NotebookText,
  ScanLine,
  Settings,
  Sparkles,
  CalendarCheck,
  Timer,
  Trash2,
  Trophy,
  type LucideIcon,
} from "lucide-react";

import { features, type FeatureKey } from "./features";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  feature: FeatureKey;
  description: string;
};

const mainNav: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard, feature: "dashboard", description: "Today at a glance" },
  { title: "My Subjects", href: "/subjects", icon: LibraryBig, feature: "subjects", description: "Subjects, folders and their files" },
  { title: "Focus Room", href: "/focus", icon: Timer, feature: "focus", description: "Pomodoro, timers and focus history" },
  { title: "Documents", href: "/documents", icon: FileText, feature: "documents", description: "All your files in one library" },
  { title: "AI Assistant", href: "/ai", icon: Sparkles, feature: "ai", description: "Explain, summarise and quiz" },
  { title: "Planner", href: "/planner", icon: CalendarCheck, feature: "planner", description: "Tasks, exams and your calendar" },
  { title: "Analytics", href: "/analytics", icon: ChartNoAxesColumn, feature: "analytics", description: "Your study patterns" },
  { title: "Achievements", href: "/achievements", icon: Trophy, feature: "achievements", description: "Badges and daily challenges" },
];

const studyToolsNav: NavItem[] = [
  { title: "Notes", href: "/notes", icon: NotebookPen, feature: "notes", description: "Typed and handwritten notes" },
  { title: "Flashcards", href: "/flashcards", icon: Layers, feature: "flashcards", description: "Decks and spaced repetition" },
  { title: "Practice tests", href: "/practice", icon: ListChecks, feature: "practice", description: "Quizzes and mock tests" },
  { title: "PDF Tools", href: "/pdf-tools", icon: FileStack, feature: "pdfTools", description: "Merge, split, convert and more" },
  { title: "Scanner", href: "/scan", icon: ScanLine, feature: "scanner", description: "Scan pages into PDFs" },
  { title: "Recordings", href: "/recordings", icon: Mic, feature: "recordings", description: "Lectures and voice notes" },
  { title: "Journal", href: "/journal", icon: NotebookText, feature: "journal", description: "Daily study reflections" },
  { title: "Bookmarks", href: "/bookmarks", icon: BookMarked, feature: "bookmarks", description: "Links, videos and PDF pages" },
];

const systemNav: NavItem[] = [
  { title: "Recycle bin", href: "/trash", icon: Trash2, feature: "trash", description: "Restore deleted items" },
  { title: "Settings", href: "/settings", icon: Settings, feature: "settings", description: "Profile, preferences and data" },
];

const enabled = (items: NavItem[]) => items.filter((item) => features[item.feature]);

export const navigation = {
  main: enabled(mainNav),
  tools: enabled(studyToolsNav),
  system: enabled(systemNav),
};

export const allNavItems: NavItem[] = [...navigation.main, ...navigation.tools, ...navigation.system];

/** Up to four destinations for the mobile bottom bar; the rest live under "More". */
const MOBILE_PRIORITY: FeatureKey[] = ["dashboard", "subjects", "focus", "planner", "notes", "documents"];
export const mobilePrimaryNav: NavItem[] = MOBILE_PRIORITY.map((key) => allNavItems.find((item) => item.feature === key))
  .filter((item): item is NavItem => Boolean(item))
  .slice(0, 4);

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
