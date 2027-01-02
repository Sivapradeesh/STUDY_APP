"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Laptop, Moon, Search, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useEffect, useMemo, useState } from "react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { allNavItems } from "@/config/nav";
import { quickActions } from "@/config/quick-actions";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { qk } from "@/lib/query-keys";
import { groupSearchHits, searchSubtitle } from "@/lib/search";
import { getSupabase } from "@/lib/supabase/client";
import { unwrap } from "@/lib/supabase/errors";
import { useCommandPalette } from "./command-palette-store";

function matches(text: string, query: string) {
  if (!query) return true;
  return text.toLowerCase().includes(query.toLowerCase());
}

export function CommandPalette() {
  const open = useCommandPalette((s) => s.open);
  const setOpen = useCommandPalette((s) => s.setOpen);
  const toggle = useCommandPalette((s) => s.toggle);
  const router = useRouter();
  const { setTheme } = useAppTheme();
  const [query, setQuery] = useState("");
  const term = useDebouncedValue(query.trim(), 200);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.key === "k" || event.key === "K") && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  const search = useQuery({
    queryKey: qk.search(term),
    queryFn: async () => unwrap(await getSupabase().rpc("search_workspace", { p_query: term, p_limit: 24 })),
    enabled: open && term.length >= 2,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  });

  const groups = useMemo(() => (term.length >= 2 ? groupSearchHits(search.data ?? []) : []), [search.data, term]);
  const actions = quickActions.filter((a) => matches(`${a.title} ${a.description}`, query.trim()));
  const pages = allNavItems.filter((item) => matches(`${item.title} ${item.description}`, query.trim()));

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setQuery("");
  }

  function go(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  const searching = search.isFetching && term.length >= 2;
  const nothing = groups.length === 0 && actions.length === 0 && pages.length === 0;

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Search Pulsera"
      description="Search your subjects, notes and files, or jump to a page"
      className="sm:max-w-xl"
    >
      <Command shouldFilter={false}>
        <CommandInput value={query} onValueChange={setQuery} placeholder="Search or type a command…" />
        <CommandList className="max-h-[min(60vh,28rem)]">
          {searching && groups.length === 0 && (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
              <Spinner /> Searching…
            </div>
          )}
          {!searching && nothing && (
            <CommandEmpty>
              {term.length >= 2 ? `Nothing matches “${term}”.` : "Type at least two letters to search."}
            </CommandEmpty>
          )}

          {groups.map((group) => (
            <CommandGroup key={group.kind} heading={group.info.label}>
              {group.hits.map((hit) => (
                <CommandItem key={`${hit.kind}-${hit.id}`} value={`${hit.kind}-${hit.id}`} onSelect={() => go(group.info.href(hit))}>
                  <group.info.icon />
                  <span className="truncate">{hit.title}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">{searchSubtitle(hit)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}

          {actions.length > 0 && (
            <>
              {groups.length > 0 && <CommandSeparator />}
              <CommandGroup heading="Quick actions">
                {actions.map((action) => (
                  <CommandItem key={action.id} value={`action-${action.id}`} onSelect={() => go(action.href)}>
                    <action.icon />
                    <span>{action.title}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{action.description}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {pages.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Go to">
                {pages.map((item) => (
                  <CommandItem key={item.href} value={`page-${item.href}`} onSelect={() => go(item.href)}>
                    <item.icon />
                    <span>{item.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {matches("theme light dark system appearance", query.trim()) && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Appearance">
                <CommandItem value="theme-light" onSelect={() => { setTheme("light"); handleOpenChange(false); }}>
                  <Sun /> Light theme
                </CommandItem>
                <CommandItem value="theme-dark" onSelect={() => { setTheme("dark"); handleOpenChange(false); }}>
                  <Moon /> Dark theme
                </CommandItem>
                <CommandItem value="theme-system" onSelect={() => { setTheme("system"); handleOpenChange(false); }}>
                  <Laptop /> Use system theme
                </CommandItem>
              </CommandGroup>
            </>
          )}
        </CommandList>
        <div className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
          <Search className="size-3.5" />
          Searches names, note text and text inside your documents. Private folders are left out.
        </div>
      </Command>
    </CommandDialog>
  );
}
