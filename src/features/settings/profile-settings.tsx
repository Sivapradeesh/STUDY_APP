"use client";

import { useAuth } from "@/features/auth/auth-provider";
import { ProfileForm } from "@/features/profile/profile-form";
import { useDailyGoalMinutes, useGoals } from "@/features/profile/use-goals";
import { useProfile } from "@/hooks/use-profile";
import { AvatarUploader } from "./avatar-uploader";
import { SettingsCard, SettingsError, SettingsSkeleton } from "./settings-card";

export function ProfileSettings() {
  const { user } = useAuth();
  const { data: profile, isPending, isError, refetch } = useProfile();
  const goal = useDailyGoalMinutes();
  const { data: goals } = useGoals();
  const overall = (period: "weekly" | "monthly") =>
    goals?.find((g) => g.period === period && g.subject_id === null)?.target_minutes ?? 0;

  if (isPending || goal.isPending) return <SettingsSkeleton />;
  if (isError || !profile) return <SettingsError onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <SettingsCard title="Photo" description="Shown on your account in Pulsera. Photos are stored privately.">
        <AvatarUploader profile={profile} />
      </SettingsCard>
      <SettingsCard
        title="Profile"
        description={
          <>
            Signed in as <span className="font-medium text-foreground">{user?.email}</span>. Your profile is only visible to you.
          </>
        }
      >
        <ProfileForm
          profile={profile}
          dailyGoalMinutes={goal.minutes}
          weeklyGoalMinutes={overall("weekly")}
          monthlyGoalMinutes={overall("monthly")}
          submitLabel="Save profile"
        />
      </SettingsCard>
    </div>
  );
}
