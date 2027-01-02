"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { features } from "@/config/features";
import { useUpdatePreferences } from "@/hooks/use-profile";
import { cn } from "@/lib/utils";
import { DASHBOARD_SECTIONS, defaultLayout, isDefaultLayout, moveItem, type LayoutItem } from "./layout";

const INFO = new Map(DASHBOARD_SECTIONS.map((s) => [s.id, s]));

export function CustomiseDashboardDialog({ open, onOpenChange, layout }: { open: boolean; onOpenChange: (open: boolean) => void; layout: LayoutItem[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">{open && <CustomiseForm layout={layout} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

function CustomiseForm({ layout, onDone }: { layout: LayoutItem[]; onDone: () => void }) {
  const update = useUpdatePreferences();
  // Sections of modules that are switched off aren't offered.
  const [items, setItems] = useState(() => layout.filter((item) => features[INFO.get(item.id)!.feature]));

  async function save() {
    // Keep hidden-by-feature sections in the saved list so they return in place if the module comes back.
    const offered = new Set(items.map((i) => i.id));
    const rest = layout.filter((i) => !offered.has(i.id));
    await update.mutateAsync({ dashboard_layout: [...items, ...rest] });
    toast.success("Dashboard updated");
    onDone();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Customise dashboard</DialogTitle>
        <DialogDescription>Choose which sections to show and in what order. This is saved to your account, so it applies on all your devices.</DialogDescription>
      </DialogHeader>
      <ul className="my-2 divide-y rounded-xl border">
        {items.map((item, index) => {
          const info = INFO.get(item.id)!;
          const id = `dash-${item.id}`;
          return (
            <li key={item.id} className={cn("flex items-center gap-3 p-3", !item.visible && "opacity-60")}>
              <Switch
                id={id}
                checked={item.visible}
                onCheckedChange={(visible) => setItems((list) => list.map((i) => (i.id === item.id ? { ...i, visible } : i)))}
                aria-describedby={`${id}-desc`}
              />
              <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-sm font-medium">{info.label}</span>
                <span id={`${id}-desc`} className="block text-xs text-muted-foreground">
                  {info.description}
                </span>
              </label>
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setItems((list) => moveItem(list, index, -1))} disabled={index === 0} aria-label={`Move ${info.label} up`}>
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => setItems((list) => moveItem(list, index, 1))}
                  disabled={index === items.length - 1}
                  aria-label={`Move ${info.label} down`}
                >
                  <ArrowDown />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <DialogFooter className="gap-2 sm:justify-between">
        <Button type="button" variant="ghost" onClick={() => setItems(defaultLayout().filter((item) => features[INFO.get(item.id)!.feature]))} disabled={isDefaultLayout(items) || update.isPending}>
          Reset to default
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void save()} disabled={update.isPending}>
            {update.isPending && <Spinner />} Save
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
