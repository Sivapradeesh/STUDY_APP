import { cn } from "@/lib/utils";

/** The Pulsera mark: a heartbeat line inside a rounded tile. */
export function LogoMark({ className, title = "Pulsera" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" role="img" aria-label={title} className={cn("size-8 shrink-0", className)}>
      <defs>
        <linearGradient id="pulsera-tile" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#14a39a" />
          <stop offset="1" stopColor="#0b6f69" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#pulsera-tile)" />
      <path
        d="M5.5 17.2h5.1l2.3-5.4 3.9 10.4 3-7.6 1.6 2.6h5.1"
        fill="none"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26.5" cy="17.2" r="1.7" fill="#ffb27a" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && <span className="text-[17px] font-semibold tracking-tight">Pulsera</span>}
    </span>
  );
}
