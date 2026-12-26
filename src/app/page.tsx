import {
  ArrowRight,
  CalendarCheck,
  ChartNoAxesColumn,
  FileStack,
  FileText,
  Layers,
  LibraryBig,
  NotebookPen,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Timer,
  MonitorSmartphone,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { features, type FeatureKey } from "@/config/features";
import { siteConfig } from "@/config/site";

const MODULES: { feature: FeatureKey; icon: LucideIcon; title: string; body: string }[] = [
  { feature: "subjects", icon: LibraryBig, title: "Subjects & folders", body: "Organise every course into subjects and nested folders, the way your syllabus is laid out." },
  { feature: "notes", icon: NotebookPen, title: "Notes", body: "Rich typed notes with tables, checklists, code and maths, plus handwritten pages." },
  { feature: "focus", icon: Timer, title: "Focus room", body: "Pomodoro, countdown and stopwatch timers that keep accurate time in the background." },
  { feature: "documents", icon: FileText, title: "Documents", body: "Keep PDFs, slides, sheets and images in private storage, with previews and search." },
  { feature: "pdfTools", icon: FileStack, title: "PDF toolkit", body: "Merge, split, compress, rotate, reorder and convert PDFs right in your browser." },
  { feature: "scanner", icon: ScanLine, title: "Scanner", body: "Turn handouts and notebooks into clean multi-page PDFs with your camera." },
  { feature: "ai", icon: Sparkles, title: "AI study help", body: "Explanations, summaries, flashcards and practice questions from your own material." },
  { feature: "planner", icon: CalendarCheck, title: "Planner", body: "Assignments, exams and recurring tasks with reminders and an exam countdown." },
  { feature: "flashcards", icon: Layers, title: "Flashcards", body: "Spaced repetition that schedules each card for the moment you are about to forget it." },
  { feature: "analytics", icon: ChartNoAxesColumn, title: "Analytics", body: "See when and what you study, your streaks and how your focus is trending." },
];

export default function LandingPage() {
  const modules = MODULES.filter((m) => features[m.feature]);

  return (
    <div className="min-h-svh overflow-x-hidden">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Button variant="ghost" asChild>
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Get started</Link>
          </Button>
        </nav>
      </header>

      <main>
        <section className="relative mx-auto max-w-6xl px-5 pt-16 pb-20 sm:pt-24">
          <div className="bg-grid absolute inset-0 -z-10 opacity-[0.35] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
          <div className="absolute top-10 left-1/2 -z-10 size-[36rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" aria-hidden />
          <div className="mx-auto max-w-3xl text-center">
            <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
              <span className="size-1.5 rounded-full bg-ember" /> Your study workspace, on every device
            </p>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-6xl">
              Keep your <span className="text-gradient-brand">study rhythm</span>.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-muted-foreground">{siteConfig.description}</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="xl" asChild>
                <Link href="/signup">
                  Create your free account <ArrowRight />
                </Link>
              </Button>
              <Button size="xl" variant="outline" asChild>
                <Link href="/login">I already have an account</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) => (
              <div key={m.feature} className="rounded-2xl border bg-card p-6 shadow-soft">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <m.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold">{m.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{m.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24">
          <div className="grid gap-6 rounded-3xl border bg-muted/40 p-8 sm:grid-cols-3">
            <div className="flex gap-3">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-medium">Private by design</p>
                <p className="text-sm text-muted-foreground">Your records and files are visible to you alone.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <MonitorSmartphone className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-medium">Installable app</p>
                <p className="text-sm text-muted-foreground">Add Pulsera to your home screen or desktop like an app.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <Timer className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-medium">Built for focus</p>
                <p className="text-sm text-muted-foreground">Calm design that gets out of the way of your work.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-sm text-muted-foreground sm:flex-row">
          <Logo compact />
          <div className="flex gap-5">
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
