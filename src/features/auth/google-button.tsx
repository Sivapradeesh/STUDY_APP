"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getSupabase } from "@/lib/supabase/client";
import { useAuthSettings } from "./use-auth-settings";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.86c2.26-2.08 3.58-5.15 3.58-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.92l-3.86-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.55.37-2.27v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.37l3.98-3.1Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.59 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.98 3.1C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  );
}

export function GoogleButton({ next, label = "Continue with Google" }: { next: string; label?: string }) {
  const settings = useAuthSettings();
  const [pending, setPending] = useState(false);
  const enabled = settings.data?.external?.google === true;

  async function signIn() {
    setPending(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await getSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, queryParams: { prompt: "select_account" } },
    });
    if (error) {
      setPending(false);
      toast.error("Couldn't start Google sign-in. Try again.");
    }
    // On success the browser navigates to Google.
  }

  if (settings.isPending) {
    return (
      <Button variant="outline" size="lg" className="w-full" disabled>
        <GoogleMark /> {label}
      </Button>
    );
  }

  if (!enabled) {
    return (
      <div className="space-y-1.5">
        <Button variant="outline" size="lg" className="w-full" disabled aria-describedby="google-unavailable">
          <GoogleMark /> {label}
        </Button>
        <p id="google-unavailable" className="text-center text-xs text-muted-foreground">
          Google sign-in hasn&apos;t been set up for this app yet.
        </p>
      </div>
    );
  }

  return (
    <Button variant="outline" size="lg" className="w-full" onClick={signIn} disabled={pending}>
      {pending ? <Spinner /> : <GoogleMark />} {label}
    </Button>
  );
}

export function AuthDivider() {
  return (
    <div className="relative my-6 text-center text-xs text-muted-foreground">
      <span className="absolute inset-x-0 top-1/2 h-px bg-border" aria-hidden />
      <span className="relative bg-background px-3">or continue with email</span>
    </div>
  );
}
