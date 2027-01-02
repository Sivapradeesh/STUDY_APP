"use client";

import { Fingerprint } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { flushAll } from "@/lib/offline/note-sync";
import { getSupabase } from "@/lib/supabase/client";
import { pluralize } from "@/lib/utilities/format";
import {
  AppLockError,
  onLockNow,
  parseAppLock,
  readAppLockRaw,
  subscribeAppLock,
  verifyAppLock,
  type AppLockConfig,
} from "./app-lock";

/** This device's app lock setting for the user, kept in step across tabs. */
export function useAppLock(userId: string): AppLockConfig | null {
  const raw = useSyncExternalStore(
    subscribeAppLock,
    () => readAppLockRaw(userId),
    () => null,
  );
  return useMemo(() => parseAppLock(raw), [raw]);
}

/**
 * Covers the app until the device confirms it's the user. Locks when the app is
 * opened (a new tab or a reload), when it comes back after being away longer than
 * the chosen time, and on "Lock now".
 */
export function AppLock() {
  const userId = useUserId();
  const config = useAppLock(userId);
  const [locked, setLocked] = useState(() => parseAppLock(readAppLockRaw(userId)) !== null);
  const hiddenAt = useRef<number | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const isLocked = locked && config !== null;
  const lockAfterMinutes = config?.lockAfterMinutes ?? null;

  useEffect(() => {
    if (lockAfterMinutes === null) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        return;
      }
      const since = hiddenAt.current;
      hiddenAt.current = null;
      if (since !== null && Date.now() - since >= lockAfterMinutes * 60_000) setLocked(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    const stopLockNow = onLockNow(() => setLocked(true));
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopLockNow();
    };
  }, [lockAfterMinutes]);

  // While locked, nothing behind the screen can be reached by keyboard, pointer or
  // screen reader, and the tab title doesn't show what was open.
  useEffect(() => {
    if (!isLocked) return;
    const screen = screenRef.current;
    const others = Array.from(document.body.children).filter((el): el is HTMLElement => el instanceof HTMLElement && el !== screen);
    const wasInert = others.map((el) => el.inert);
    for (const el of others) el.inert = true;

    // The router may set the page title after the lock appears (on a fresh load),
    // so keep replacing it and remember the latest real one for when it unlocks.
    const lockedTitle = "Pulsera is locked";
    let realTitle = document.title;
    const keepTitle = () => {
      if (document.title === lockedTitle) return;
      realTitle = document.title;
      document.title = lockedTitle;
    };
    keepTitle();
    const observer = new MutationObserver(keepTitle);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });

    return () => {
      observer.disconnect();
      others.forEach((el, i) => {
        el.inert = wasInert[i];
      });
      document.title = realTitle;
    };
  }, [isLocked]);

  if (!isLocked || !config) return null;
  return createPortal(
    <div ref={screenRef} className="fixed inset-0 z-[2147483647] overflow-y-auto bg-background">
      <LockScreen userId={userId} credentialId={config.credentialId} onUnlocked={() => setLocked(false)} />
    </div>,
    document.body,
  );
}

function LockScreen({ userId, credentialId, onUnlocked }: { userId: string; credentialId: string; onUnlocked: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"unlock" | "signout" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState<number | null>(null);

  async function unlock() {
    setBusy("unlock");
    setError(null);
    try {
      await verifyAppLock(credentialId);
      onUnlocked();
    } catch (e) {
      setError(e instanceof AppLockError ? e.message : "Your device couldn't confirm it's you. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function signOut(force = false) {
    setBusy("signout");
    setError(null);
    if (!force) {
      // Signing out clears this device, so try to save offline note edits first.
      const { remaining } = await flushAll(userId);
      if (remaining > 0) {
        setUnsaved(remaining);
        setBusy(null);
        return;
      }
    }
    // Local sign-out works offline too; sign-out also turns app lock off on this device.
    const { error: signOutError } = await getSupabase().auth.signOut({ scope: "local" });
    if (signOutError) {
      setError("Couldn't sign out. Try again.");
      setBusy(null);
      return;
    }
    router.replace("/login");
  }

  return (
    <main role="dialog" aria-modal="true" aria-labelledby="app-lock-title" aria-describedby="app-lock-hint" className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6 text-center">
        <LogoMark className="mx-auto size-14" />
        <div className="space-y-2">
          <h1 id="app-lock-title" className="text-xl font-semibold tracking-tight">
            Pulsera is locked
          </h1>
          <p id="app-lock-hint" className="text-sm text-muted-foreground">
            Use your fingerprint, face or device PIN to carry on.
          </p>
        </div>
        <Button size="lg" className="w-full" onClick={() => void unlock()} disabled={busy !== null} autoFocus>
          {busy === "unlock" ? <Spinner /> : <Fingerprint />} Unlock
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="space-y-3 border-t pt-4 text-sm text-muted-foreground">
          {unsaved === null ? (
            <p>
              Can&apos;t unlock?{" "}
              <button
                type="button"
                className="font-medium text-foreground underline underline-offset-4 disabled:opacity-50"
                onClick={() => void signOut()}
                disabled={busy !== null}
              >
                Sign out
              </button>{" "}
              and sign back in with your password. Signing out turns app lock off on this device.
            </p>
          ) : (
            <div role="alert" className="space-y-3">
              <p>
                {pluralize(unsaved, "note change")} on this device {unsaved === 1 ? "hasn't" : "haven't"} been saved to your account yet. Signing out now removes{" "}
                {unsaved === 1 ? "it" : "them"}.
              </p>
              <div className="flex justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setUnsaved(null)} disabled={busy !== null}>
                  Keep them
                </Button>
                <Button variant="destructive" size="sm" onClick={() => void signOut(true)} disabled={busy !== null}>
                  {busy === "signout" && <Spinner />} Sign out anyway
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
