import Link from "next/link";

import { quickActions, type QuickAction } from "@/config/quick-actions";
import { cn } from "@/lib/utils";

const TONES: Record<QuickAction["tone"], string> = {
  primary: "bg-primary/12 text-primary",
  ember: "bg-ember/14 text-ember",
  indigo: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-300",
  rose: "bg-rose-500/12 text-rose-600 dark:text-rose-300",
  amber: "bg-amber-500/14 text-amber-700 dark:text-amber-300",
  sky: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  violet: "bg-violet-500/12 text-violet-600 dark:text-violet-300",
};

export function QuickActionsGrid() {
  if (quickActions.length === 0) return null;
  return (
    <section aria-labelledby="quick-actions-heading">
      <h2 id="quick-actions-heading" className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        Quick actions
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8">
        {quickActions.map(({ id, title, description, href, icon: Icon, tone }) => (
          <Link
            key={id}
            href={href}
            className="group flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:hover:translate-y-0"
          >
            <span className={cn("flex size-10 items-center justify-center rounded-xl", TONES[tone])}>
              <Icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
