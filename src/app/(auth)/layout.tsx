import Link from "next/link";
import type { ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { features } from "@/config/features";

// Only claims about modules that are built and switched on.
const HIGHLIGHTS = [
  features.notes ? "Subjects, folders and notes in one place" : "Subjects and nested folders, organised your way",
  features.focus && "Focus timer that keeps time even when you switch tabs",
  "Private by default: only you can see your work",
].filter((line): line is string => Boolean(line));

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[oklch(0.25_0.04_200)] p-10 text-white lg:flex lg:flex-col">
        <div className="bg-grid absolute inset-0 opacity-[0.08]" aria-hidden />
        <div
          className="absolute -top-32 -right-24 size-[28rem] rounded-full bg-[oklch(0.62_0.12_186)] opacity-40 blur-3xl"
          aria-hidden
        />
        <div
          className="absolute -bottom-40 -left-20 size-[26rem] rounded-full bg-[oklch(0.72_0.15_55)] opacity-25 blur-3xl"
          aria-hidden
        />
        <Link href="/" className="relative z-10 w-fit">
          <Logo />
        </Link>
        <div className="relative z-10 mt-auto max-w-md space-y-6">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight">
            Keep your study rhythm, one focused session at a time.
          </h2>
          <ul className="space-y-3 text-white/80">
            {HIGHLIGHTS.map((line) => (
              <li key={line} className="flex items-start gap-3">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[oklch(0.8_0.12_60)]" />
                {line}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="mb-10 w-fit lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">{children}</div>
        <p className="mt-10 text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            Privacy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="underline-offset-4 hover:underline">
            Terms
          </Link>
        </p>
      </main>
    </div>
  );
}
