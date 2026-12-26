import {
  Atom,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Calculator,
  ChartLine,
  Cloud,
  Code,
  Cpu,
  Database,
  Dna,
  Dumbbell,
  FlaskConical,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Languages,
  Leaf,
  Lightbulb,
  Microscope,
  Music,
  Network,
  Palette,
  PenTool,
  Scale,
  Server,
  ShieldCheck,
  Sigma,
  type LucideIcon,
} from "lucide-react";

/** Literal class names so Tailwind generates them. Keys match the database check (^[a-z]{3,20}$). */
export const SUBJECT_COLORS = {
  teal: { label: "Teal", swatch: "bg-teal-500", soft: "bg-teal-500/12", text: "text-teal-700 dark:text-teal-300", border: "border-teal-500/40" },
  emerald: { label: "Emerald", swatch: "bg-emerald-500", soft: "bg-emerald-500/12", text: "text-emerald-700 dark:text-emerald-300", border: "border-emerald-500/40" },
  lime: { label: "Lime", swatch: "bg-lime-500", soft: "bg-lime-500/14", text: "text-lime-700 dark:text-lime-300", border: "border-lime-500/40" },
  amber: { label: "Amber", swatch: "bg-amber-500", soft: "bg-amber-500/14", text: "text-amber-700 dark:text-amber-300", border: "border-amber-500/40" },
  orange: { label: "Orange", swatch: "bg-orange-500", soft: "bg-orange-500/12", text: "text-orange-700 dark:text-orange-300", border: "border-orange-500/40" },
  rose: { label: "Rose", swatch: "bg-rose-500", soft: "bg-rose-500/12", text: "text-rose-700 dark:text-rose-300", border: "border-rose-500/40" },
  pink: { label: "Pink", swatch: "bg-pink-500", soft: "bg-pink-500/12", text: "text-pink-700 dark:text-pink-300", border: "border-pink-500/40" },
  violet: { label: "Violet", swatch: "bg-violet-500", soft: "bg-violet-500/12", text: "text-violet-700 dark:text-violet-300", border: "border-violet-500/40" },
  indigo: { label: "Indigo", swatch: "bg-indigo-500", soft: "bg-indigo-500/12", text: "text-indigo-700 dark:text-indigo-300", border: "border-indigo-500/40" },
  sky: { label: "Sky", swatch: "bg-sky-500", soft: "bg-sky-500/12", text: "text-sky-700 dark:text-sky-300", border: "border-sky-500/40" },
  cyan: { label: "Cyan", swatch: "bg-cyan-500", soft: "bg-cyan-500/12", text: "text-cyan-700 dark:text-cyan-300", border: "border-cyan-500/40" },
  slate: { label: "Slate", swatch: "bg-slate-500", soft: "bg-slate-500/12", text: "text-slate-700 dark:text-slate-300", border: "border-slate-500/40" },
} as const;

export type SubjectColor = keyof typeof SUBJECT_COLORS;
export const SUBJECT_COLOR_KEYS = Object.keys(SUBJECT_COLORS) as SubjectColor[];

export function subjectColor(key: string | null | undefined) {
  return SUBJECT_COLORS[(key ?? "teal") as SubjectColor] ?? SUBJECT_COLORS.teal;
}

/** Keys match the database check (^[a-z0-9-]{1,40}$). */
export const SUBJECT_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  "book-open": { label: "Book", icon: BookOpen },
  "graduation-cap": { label: "Graduation", icon: GraduationCap },
  calculator: { label: "Maths", icon: Calculator },
  sigma: { label: "Statistics", icon: Sigma },
  atom: { label: "Physics", icon: Atom },
  "flask-conical": { label: "Chemistry", icon: FlaskConical },
  dna: { label: "Biology", icon: Dna },
  microscope: { label: "Lab", icon: Microscope },
  "heart-pulse": { label: "Medicine", icon: HeartPulse },
  code: { label: "Programming", icon: Code },
  cpu: { label: "Computing", icon: Cpu },
  database: { label: "Databases", icon: Database },
  network: { label: "Networks", icon: Network },
  cloud: { label: "Cloud", icon: Cloud },
  server: { label: "Systems", icon: Server },
  "shield-check": { label: "Security", icon: ShieldCheck },
  "chart-line": { label: "Economics", icon: ChartLine },
  briefcase: { label: "Business", icon: Briefcase },
  scale: { label: "Law", icon: Scale },
  landmark: { label: "History", icon: Landmark },
  globe: { label: "Geography", icon: Globe },
  languages: { label: "Languages", icon: Languages },
  "pen-tool": { label: "Writing", icon: PenTool },
  palette: { label: "Art & design", icon: Palette },
  music: { label: "Music", icon: Music },
  building: { label: "Architecture", icon: Building2 },
  leaf: { label: "Environment", icon: Leaf },
  brain: { label: "Psychology", icon: Brain },
  dumbbell: { label: "Sports", icon: Dumbbell },
  lightbulb: { label: "General", icon: Lightbulb },
};

export const SUBJECT_ICON_KEYS = Object.keys(SUBJECT_ICONS);

export function subjectIcon(key: string | null | undefined): LucideIcon {
  return SUBJECT_ICONS[key ?? "book-open"]?.icon ?? BookOpen;
}
