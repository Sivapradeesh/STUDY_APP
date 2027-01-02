"use client";

import { Mic, MicOff } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDictation } from "@/hooks/use-dictation";
import { cn } from "@/lib/utils";

/**
 * Microphone toggle that types what you say into a field. Hidden in browsers
 * without speech recognition (Firefox), so it never shows as a dead button.
 */
export function DictationButton({ onText, label = "Voice typing", className }: { onText: (text: string) => void; label?: string; className?: string }) {
  const { supported, listening, interim, error, toggle } = useDictation(onText);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  if (!supported) return null;

  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={listening ? "destructive" : "ghost"}
            size="icon"
            className={cn("size-8 shrink-0", listening && "animate-pulse")}
            onClick={toggle}
            aria-pressed={listening}
            aria-label={listening ? `Stop ${label.toLowerCase()}` : label}
          >
            {listening ? <MicOff /> : <Mic />}
          </Button>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          {listening ? "Listening… click to stop" : `${label}. Your browser's speech service turns speech into text; Pulsera doesn't keep the audio.`}
        </TooltipContent>
      </Tooltip>
      {listening && (
        <span className="truncate text-xs text-muted-foreground" aria-live="polite">
          {interim || "Listening…"}
        </span>
      )}
    </div>
  );
}
