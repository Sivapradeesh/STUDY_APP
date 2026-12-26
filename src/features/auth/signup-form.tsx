"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { getSupabase } from "@/lib/supabase/client";
import { browserTimeZone } from "@/lib/utilities/dates";
import { safeNextPath } from "@/lib/utilities/redirect";
import { AuthDivider, GoogleButton } from "./google-button";
import { PasswordInput, PasswordStrength } from "./password-input";
import { signupSchema, type SignupValues } from "./schemas";

export function SignupForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const next = safeNextPath(searchParams.get("next"));
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { full_name: "", email: "", password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: "password" });

  function emailRedirectTo() {
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
  }

  async function onSubmit(values: SignupValues) {
    const { data, error } = await getSupabase().auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: emailRedirectTo(),
        // Read by the database when it creates the profile.
        data: { full_name: values.full_name, time_zone: browserTimeZone() },
      },
    });
    if (error) {
      if (error.code === "weak_password") form.setError("password", { message: error.message });
      else if (error.code === "user_already_exists") form.setError("email", { message: "An account with this email already exists. Sign in instead." });
      else if (error.code === "signup_disabled") toast.error("New sign-ups are currently turned off.");
      else if (error.status === 429) toast.error("Too many sign-up emails were sent recently. Try again in a few minutes.");
      else toast.error(error.message || "Couldn't create your account. Try again.");
      return;
    }
    if (data.session) {
      router.replace(next);
      return;
    }
    setSentTo(values.email);
  }

  async function resend() {
    if (!sentTo) return;
    setResending(true);
    const { error } = await getSupabase().auth.resend({ type: "signup", email: sentTo, options: { emailRedirectTo: emailRedirectTo() } });
    setResending(false);
    if (error) toast.error(error.status === 429 ? "Please wait a few minutes before requesting another email." : error.message);
    else toast.success("Sent again. Check your inbox and spam folder.");
  }

  if (sentTo) {
    return (
      <div className="text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
          <MailCheck className="size-6" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a confirmation link to <span className="font-medium text-foreground">{sentTo}</span>. Open it to activate
          your account.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button variant="outline" onClick={resend} disabled={resending}>
            {resending && <Spinner />} Resend email
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/login">Back to sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">Free, private and ready in a minute.</p>

      <div className="mt-6">
        <GoogleButton next={next} label="Sign up with Google" />
      </div>
      <AuthDivider />

      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <FieldGroup>
          <Field data-invalid={!!errors.full_name}>
            <FieldLabel htmlFor="full_name">Full name</FieldLabel>
            <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...form.register("full_name")} />
            <FieldError errors={[errors.full_name]} />
          </Field>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" autoComplete="email" inputMode="email" aria-invalid={!!errors.email} {...form.register("email")} />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
            <PasswordStrength password={password} />
            <FieldError errors={[errors.password]} />
          </Field>
          <Field data-invalid={!!errors.confirm}>
            <FieldLabel htmlFor="confirm">Confirm password</FieldLabel>
            <PasswordInput id="confirm" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
            <FieldError errors={[errors.confirm]} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Spinner />} Create account
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            By creating an account you agree to the{" "}
            <Link href="/terms" className="underline underline-offset-4">Terms</Link> and{" "}
            <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>.
          </p>
        </FieldGroup>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
