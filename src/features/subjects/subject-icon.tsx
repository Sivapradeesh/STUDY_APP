import { BookOpen } from "lucide-react";

import { SUBJECT_ICONS, subjectColor } from "@/config/subject-appearance";
import { cn } from "@/lib/utils";

export function SubjectIconBadge({
  icon,
  color,
  size = "md",
  className,
}: {
  icon: string | null | undefined;
  color: string | null | undefined;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const Icon = SUBJECT_ICONS[icon ?? ""]?.icon ?? BookOpen;
  const tone = subjectColor(color);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl",
        tone.soft,
        tone.text,
        size === "sm" && "size-7 rounded-lg [&>svg]:size-3.5",
        size === "md" && "size-10 [&>svg]:size-5",
        size === "lg" && "size-12 rounded-2xl [&>svg]:size-6",
        className,
      )}
    >
      <Icon />
    </span>
  );
}
