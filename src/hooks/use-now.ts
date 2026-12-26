import { useSyncExternalStore } from "react";

/**
 * Current time as a render-safe value. Components re-render when the clock
 * ticks, without calling Date.now() during render.
 */
function createClock(intervalMs: number) {
  let now = Date.now();
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();

  const tick = () => {
    now = Date.now();
    listeners.forEach((listener) => listener());
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      now = Date.now();
      if (!timer) timer = setInterval(tick, intervalMs);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer) {
          clearInterval(timer);
          timer = undefined;
        }
      };
    },
    getSnapshot: () => now,
  };
}

const minuteClock = createClock(30_000);
const secondClock = createClock(1_000);

/** Server snapshot is 0: callers render a neutral placeholder until hydrated. */
export function useNow(precision: "minute" | "second" = "minute"): number {
  const clock = precision === "second" ? secondClock : minuteClock;
  return useSyncExternalStore(clock.subscribe, clock.getSnapshot, () => 0);
}
