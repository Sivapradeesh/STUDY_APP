import { File, FileAudio, FileImage, FileSpreadsheet, FileText, FileType2, Presentation, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const KIND_STYLE: Record<string, { icon: LucideIcon; className: string }> = {
  pdf: { icon: FileType2, className: "bg-red-500/12 text-red-600 dark:text-red-400" },
  word: { icon: FileText, className: "bg-blue-500/12 text-blue-600 dark:text-blue-400" },
  presentation: { icon: Presentation, className: "bg-orange-500/12 text-orange-600 dark:text-orange-400" },
  spreadsheet: { icon: FileSpreadsheet, className: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  image: { icon: FileImage, className: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
  text: { icon: FileText, className: "bg-slate-500/12 text-slate-600 dark:text-slate-300" },
  audio: { icon: FileAudio, className: "bg-sky-500/12 text-sky-600 dark:text-sky-400" },
};

export function DocumentIcon({ kind, className, size = "md" }: { kind: string; className?: string; size?: "sm" | "md" | "lg" }) {
  const style = KIND_STYLE[kind] ?? { icon: File, className: "bg-muted text-muted-foreground" };
  const Icon = style.icon;
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg",
        size === "sm" ? "size-8" : size === "lg" ? "size-14 rounded-xl" : "size-10",
        style.className,
        className,
      )}
      aria-hidden
    >
      <Icon className={size === "lg" ? "size-7" : size === "sm" ? "size-4" : "size-5"} />
    </div>
  );
}
