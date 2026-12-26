"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { allNavItems, isActivePath, mobilePrimaryNav } from "@/config/nav";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./theme-toggle";

/** Bottom navigation for phones and small tablets (hidden from md up, where the sidebar shows). */
export function MobileNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const primaryHrefs = new Set(mobilePrimaryNav.map((item) => item.href));
  const moreItems = allNavItems.filter((item) => !primaryHrefs.has(item.href));
  const moreActive = moreItems.some((item) => isActivePath(pathname, item.href));

  return (
    <>
      <nav
        aria-label="Main"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch justify-around px-1">
          {mobilePrimaryNav.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      active && "bg-primary/12",
                    )}
                  >
                    <item.icon className="size-5" />
                  </span>
                  {item.title.replace("My ", "")}
                </Link>
              </li>
            );
          })}
          {moreItems.length > 0 && (
            <li className="flex-1">
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-haspopup="dialog"
                className={cn(
                  "flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  moreActive ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", moreActive && "bg-primary/12")}>
                  <Ellipsis className="size-5" />
                </span>
                More
              </button>
            </li>
          )}
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="pb-safe max-h-[85svh] rounded-t-3xl">
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">All Pulsera sections</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-3 gap-2 overflow-y-auto px-4 pb-4 sm:grid-cols-4">
            {moreItems.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-medium transition-colors hover:bg-muted",
                    active && "border-primary/40 bg-primary/8 text-primary",
                  )}
                >
                  <item.icon className="size-5" />
                  {item.title}
                </Link>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t px-4 pt-3 pb-4 text-sm">
            <span className="text-muted-foreground">Appearance</span>
            <ThemeToggle />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
