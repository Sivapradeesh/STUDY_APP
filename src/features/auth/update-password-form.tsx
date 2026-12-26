"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "./auth-provider";
import { PasswordInput, PasswordStrength } from "./password-input";
import { updatePasswordSchema, type UpdatePasswordValues } from "./schemas";

export function UpdatePasswordForm() {
  const { status } = useAuth();
  const router = useRouter();
  const form = useForm<UpdatePasswordValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: "password" });

  async function onSubmit(values: UpdatePasswordValues) {
    const { error } = await getSupabase().auth.updateUser({ password: values.password });
    if (error) {
      if (error.code === "same_password") form.setError("password", { message: "Choose a password you haven't used here before" });
      else if (error.code === "weak_password") form.setError("password", { message: error.message });
      else toast.error(error.message || "Couldn't update your password.");
      return;
    }
    toast.success("Password updated");
    router.replace("/dashboard");
  }

  if (status === "loading") {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    );
  }

  if (status === "signed-out") {
    return (
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Link expired</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your reset link has expired or was already used. Request a new one.</p>
        <Button className="mt-6" asChild>
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
        <KeyRound className="size-5" />
      </span>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted-foreground">You&apos;ll stay signed in on this device.</p>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="mt-6">
        <FieldGroup>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">New password</FieldLabel>
            <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
            <PasswordStrength password={password} />
            <FieldError errors={[errors.password]} />
          </Field>
          <Field data-invalid={!!errors.confirm}>
            <FieldLabel htmlFor="confirm">Confirm new password</FieldLabel>
            <PasswordInput id="confirm" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
            <FieldError errors={[errors.confirm]} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Spinner />} Update password
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}
