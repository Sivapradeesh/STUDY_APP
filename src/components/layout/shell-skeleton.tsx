import { LogoMark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown while the session is read from the device (a few milliseconds) and during prerender. */
export function ShellSkeleton() {
  return (
    <div className="flex min-h-svh" aria-busy="true" aria-label="Loading Pulsera">
      <aside className="hidden w-64 shrink-0 flex-col gap-3 border-r bg-sidebar p-4 md:flex">
        <div className="flex items-center gap-2.5 pb-4">
          <LogoMark />
          <Skeleton className="h-4 w-20" />
        </div>
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full rounded-lg" />
        ))}
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center gap-3 border-b px-4">
          <Skeleton className="h-8 w-48 rounded-lg" />
          <div className="ml-auto flex gap-2">
            <Skeleton className="size-8 rounded-full" />
          </div>
        </div>
        <div className="space-y-4 p-4 sm:p-6 lg:p-8">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
