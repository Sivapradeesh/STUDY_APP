"use client";

import { RefreshCw } from "lucide-react";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useUserId } from "@/features/auth/auth-provider";
import { ProfileForm } from "@/features/profile/profile-form";
import { useDailyGoalMinutes } from "@/features/profile/use-goals";
import { useProfile, useUpdateProfile } from "@/hooks/use-profile";
import { browserTimeZone, isValidTimeZone } from "@/lib/utilities/dates";
import type { Profile } from "@/services/profile";

/** Shows a short welcome form the first time someone signs in. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: profile, isPending, isError, refetch } = useProfile();

  if (isPending) return <PageLoading />;
  if (isError || !profile) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <p className="font-medium">We couldn&apos;t load your profile.</p>
        <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
        <Button variant="outline" onClick={() => refetch()}>
          <RefreshCw /> Retry
        </Button>
      </div>
    );
  }
  if (!profile.onboarded_at && !pathname.startsWith("/settings")) return <Onboarding profile={profile} />;
  return <>{children}</>;
}

function PageLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function Onboarding({ profile }: { profile: Profile }) {
  const userId = useUserId();
  const { minutes, isPending } = useDailyGoalMinutes();
  const updateProfile = useUpdateProfile();
  const [skipping, setSkipping] = useState(false);
  // New accounts start on UTC unless sign-up passed the device time zone.
  const detectedZone = useMemo(() => {
    const zone = browserTimeZone();
    return profile.time_zone === "UTC" && isValidTimeZone(zone) ? zone : undefined;
  }, [profile.time_zone]);

  async function skip() {
    setSkipping(true);
    try {
      await updateProfile.mutateAsync({
        onboarded_at: new Date().toISOString(),
        ...(detectedZone ? { time_zone: detectedZone } : {}),
      });
    } catch {
      setSkipping(false);
      toast.error("Couldn't save. Try again.");
    }
  }

  if (isPending) return <PageLoading />;

  return (
    <div className="mx-auto max-w-2xl py-4 sm:py-8">
      <div className="mb-6 flex items-center gap-3">
        <LogoMark className="size-10" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to Pulsera</h1>
          <p className="text-sm text-muted-foreground">A few details to set up your workspace. You can change them later in Settings.</p>
        </div>
      </div>
      <Card>
        <CardContent className="pt-6">
          <ProfileForm
            key={userId}
            profile={profile}
            dailyGoalMinutes={minutes}
            suggestedGoalMinutes={60}
            defaultTimeZone={detectedZone}
            submitLabel="Save and continue"
            markOnboarded
            secondaryAction={
              <Button type="button" variant="ghost" size="lg" onClick={skip} disabled={skipping}>
                Skip for now
              </Button>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
