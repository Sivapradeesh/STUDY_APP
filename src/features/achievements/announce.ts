/**
 * Decides which unlocks are new since this device last looked, so each one is
 * announced once. The first look on a device records what is already unlocked
 * without announcing it (no flood of old badges after signing in elsewhere).
 */
export function diffSeen(seen: string[] | null, current: string[]): { fresh: string[]; next: string[] } {
  if (seen === null) return { fresh: [], next: [...new Set(current)] };
  const known = new Set(seen);
  const fresh = [...new Set(current)].filter((code) => !known.has(code));
  return { fresh, next: [...known, ...fresh] };
}

/** Reads, diffs and stores the seen list for one user and kind (localStorage, this device only). */
export function takeFresh(kind: "achievements" | "challenges", userId: string, current: string[], keep?: (code: string) => boolean): string[] {
  const key = `pulsera:${kind}:seen:${userId}`;
  let seen: string[] | null = null;
  try {
    const raw = window.localStorage.getItem(key);
    seen = raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return []; // Storage unavailable: stay quiet rather than repeat announcements.
  }
  const { fresh, next } = diffSeen(seen, current);
  try {
    window.localStorage.setItem(key, JSON.stringify(keep ? next.filter(keep) : next));
  } catch {
    // Not remembered; at worst an unlock is announced again on this device.
  }
  return fresh;
}
