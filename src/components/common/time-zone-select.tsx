"use client";

import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { browserTimeZone, supportedTimeZones } from "@/lib/utilities/dates";
import { cn } from "@/lib/utils";

function offsetLabel(zone: string) {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName");
    return part?.value.replace("GMT", "UTC") ?? "";
  } catch {
    return "";
  }
}

export function TimeZoneSelect({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (zone: string) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const zones = useMemo(() => {
    const list = supportedTimeZones();
    return list.includes("UTC") ? list : ["UTC", ...list];
  }, []);
  const detected = useMemo(() => browserTimeZone(), []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className="w-full justify-between font-normal"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Globe className="text-muted-foreground" />
            <span className="truncate">{value.replaceAll("_", " ")}</span>
            <span className="text-xs text-muted-foreground">{offsetLabel(value)}</span>
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search city or region…" />
          <CommandList className="max-h-72">
            <CommandEmpty>No time zone found.</CommandEmpty>
            {detected !== value && (
              <CommandGroup heading="Detected on this device">
                <CommandItem
                  value={`detected ${detected}`}
                  onSelect={() => {
                    onChange(detected);
                    setOpen(false);
                  }}
                >
                  {detected.replaceAll("_", " ")}
                  <span className="ml-auto text-xs text-muted-foreground">{offsetLabel(detected)}</span>
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup heading="All time zones">
              {zones.map((zone) => (
                <CommandItem
                  key={zone}
                  value={zone}
                  onSelect={() => {
                    onChange(zone);
                    setOpen(false);
                  }}
                >
                  <Check className={cn(zone === value ? "opacity-100" : "opacity-0")} />
                  {zone.replaceAll("_", " ")}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
