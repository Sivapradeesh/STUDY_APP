"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LogOut, MonitorSmartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/features/auth/auth-provider";
import { PasswordInput, PasswordStrength } from "@/features/auth/password-input";
import { emailSchema, newPasswordSchema } from "@/features/auth/schemas";
import { getSupabase } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/supabase/errors";
import { AppLockSettings } from "@/features/security/app-lock-settings";
import { SettingsCard } from "./settings-card";

const PROVIDER_LABEL: Record<string, string> = { email: "Email and password", google: "Google" };

export function SecuritySettings() {
  const { user } = useAuth();
  const identities = user?.identities ?? [];
  const hasPassword = identities.some((i) => i.provider === "email");

  return (
    <div className="space-y-6">
      <SettingsCard title="Sign-in methods" description="Ways you can sign in to this account.">
        <ul className="space-y-2">
          {identities.length === 0 && <li className="text-sm text-muted-foreground">Email and password</li>}
          {identities.map((identity) => (
            <li key={identity.identity_id ?? identity.id} className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm">
              <span>{PROVIDER_LABEL[identity.provider] ?? identity.provider}</span>
              <Badge variant="secondary">Connected</Badge>
            </li>
          ))}
        </ul>
      </SettingsCard>

      <SettingsCard title="Email address" description={<>Current: <span className="font-medium text-foreground">{user?.email}</span></>}>
        <ChangeEmailForm currentEmail={user?.email ?? ""} />
      </SettingsCard>

      <SettingsCard
        title={hasPassword ? "Change password" : "Add a password"}
        description={hasPassword ? "Use at least 8 characters with a letter and a number." : "Lets you sign in with your email as well as Google."}
      >
        <PasswordForm email={user?.email ?? ""} requireCurrent={hasPassword} />
      </SettingsCard>

      <AppLockSettings />

      <SessionsCard />
    </div>
  );
}

const emailFormSchema = z.object({ email: emailSchema });

function ChangeEmailForm({ currentEmail }: { currentEmail: string }) {
  const form = useForm<z.infer<typeof emailFormSchema>>({ resolver: zodResolver(emailFormSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit({ email }: z.infer<typeof emailFormSchema>) {
    if (email.toLowerCase() === currentEmail.toLowerCase()) {
      form.setError("email", { message: "This is already your email address" });
      return;
    }
    const { error } = await getSupabase().auth.updateUser(
      { email },
      { emailRedirectTo: `${window.location.origin}/auth/callback?next=/settings/security` },
    );
    if (error) {
      if (error.code === "email_exists") form.setError("email", { message: "Another account already uses this email" });
      else toast.error(error.status === 429 ? "Too many requests. Try again in a few minutes." : error.message);
      return;
    }
    form.reset();
    toast.success("Check your inbox", { description: "Open the confirmation link we sent to finish changing your email." });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <Field data-invalid={!!errors.email} className="flex-1">
        <FieldLabel htmlFor="new-email" className="sr-only">
          New email address
        </FieldLabel>
        <Input id="new-email" type="email" autoComplete="email" placeholder="New email address" aria-invalid={!!errors.email} {...form.register("email")} />
        <FieldError errors={[errors.email]} />
      </Field>
      <Button type="submit" variant="outline" disabled={isSubmitting}>
        {isSubmitting && <Spinner />} Change email
      </Button>
    </form>
  );
}

const passwordFormSchema = z
  .object({ current: z.string(), password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

function PasswordForm({ email, requireCurrent }: { email: string; requireCurrent: boolean }) {
  const form = useForm<z.infer<typeof passwordFormSchema>>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { current: "", password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: "password" });

  async function onSubmit(values: z.infer<typeof passwordFormSchema>) {
    const supabase = getSupabase();
    if (requireCurrent) {
      if (!values.current) {
        form.setError("current", { message: "Enter your current password" });
        return;
      }
      // Confirms it's really you before changing the password.
      const { error } = await supabase.auth.signInWithPassword({ email, password: values.current });
      if (error) {
        form.setError("current", { message: error.code === "invalid_credentials" ? "That password isn't right" : error.message });
        return;
      }
    }
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      if (error.code === "same_password") form.setError("password", { message: "Choose a password you haven't used here" });
      else if (error.code === "weak_password") form.setError("password", { message: "Choose a stronger password" });
      else toast.error(error.message);
      return;
    }
    form.reset();
    toast.success(requireCurrent ? "Password changed" : "Password added");
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="max-w-md">
        {requireCurrent && (
          <Field data-invalid={!!errors.current}>
            <FieldLabel htmlFor="current-password">Current password</FieldLabel>
            <PasswordInput id="current-password" autoComplete="current-password" aria-invalid={!!errors.current} {...form.register("current")} />
            <FieldError errors={[errors.current]} />
          </Field>
        )}
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="settings-new-password">New password</FieldLabel>
          <PasswordInput id="settings-new-password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
          <PasswordStrength password={password} />
          <FieldError errors={[errors.password]} />
        </Field>
        <Field data-invalid={!!errors.confirm}>
          <FieldLabel htmlFor="settings-confirm-password">Confirm new password</FieldLabel>
          <PasswordInput id="settings-confirm-password" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
          <FieldError errors={[errors.confirm]} />
        </Field>
        <div>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Spinner />} {requireCurrent ? "Change password" : "Add password"}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

function SessionsCard() {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"others" | "global" | null>(null);

  async function signOut(scope: "others" | "global") {
    const { error } = await getSupabase().auth.signOut({ scope });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    if (scope === "global") router.replace("/login");
    else toast.success("Signed out of your other devices");
  }

  return (
    <SettingsCard title="Devices" description="Sign out wherever else you're signed in, for example on a shared computer.">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setConfirm("others")}>
          <MonitorSmartphone /> Sign out of other devices
        </Button>
        <Button variant="outline" onClick={() => setConfirm("global")}>
          <LogOut /> Sign out everywhere
        </Button>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === "global" ? "Sign out everywhere?" : "Sign out of other devices?"}
        description={
          confirm === "global"
            ? "You'll be signed out on every device, including this one."
            : "Other devices stay signed in until their current session ends, then they must sign in again (usually within an hour)."
        }
        confirmLabel="Sign out"
        onConfirm={() => confirm && signOut(confirm)}
      />
    </SettingsCard>
  );
}
