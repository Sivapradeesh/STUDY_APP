"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { getSupabase } from "@/lib/supabase/client";
import { authErrorMessage, safeNextPath } from "@/lib/utilities/redirect";
import { AuthDivider, GoogleButton } from "./google-button";
import { PasswordInput } from "./password-input";
import { loginSchema, type LoginValues } from "./schemas";

export function LoginForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const next = safeNextPath(searchParams.get("next"));
  const errorCode = searchParams.get("error");
  const linkMessage = authErrorMessage(errorCode);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit(values: LoginValues) {
    setUnconfirmed(null);
    const { error } = await getSupabase().auth.signInWithPassword(values);
    if (!error) {
      router.replace(next);
      return;
    }
    if (error.code === "email_not_confirmed") {
      setUnconfirmed(values.email);
    } else if (error.code === "invalid_credentials") {
      form.setError("password", { message: "Email or password is incorrect" });
    } else if (error.status === 429) {
      toast.error("Too many attempts. Wait a minute and try again.");
    } else {
      toast.error(error.message || "Couldn't sign in. Try again.");
    }
  }

  async function resend() {
    if (!unconfirmed) return;
    setResending(true);
    const { error } = await getSupabase().auth.resend({
      type: "signup",
      email: unconfirmed,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setResending(false);
    if (error) toast.error(error.status === 429 ? "Please wait a few minutes before requesting another email." : error.message);
    else toast.success("Confirmation email sent. Check your inbox.");
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to continue to your workspace.</p>

      {linkMessage && (
        <Alert className="mt-6" variant={errorCode === "confirm_elsewhere" ? "default" : "destructive"}>
          {errorCode === "confirm_elsewhere" ? <MailCheck /> : <TriangleAlert />}
          <AlertDescription>{linkMessage}</AlertDescription>
        </Alert>
      )}

      {unconfirmed && (
        <Alert className="mt-6">
          <MailCheck />
          <AlertTitle>Confirm your email first</AlertTitle>
          <AlertDescription>
            <p>We sent a confirmation link when you signed up. Open it, then sign in.</p>
            <Button variant="link" className="h-auto p-0" onClick={resend} disabled={resending}>
              {resending ? "Sending…" : "Send the link again"}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="mt-6">
        <GoogleButton next={next} />
      </div>
      <AuthDivider />

      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <FieldGroup>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" autoComplete="email" inputMode="email" aria-invalid={!!errors.email} {...form.register("email")} />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field data-invalid={!!errors.password}>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Link href="/forgot-password" className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                Forgot password?
              </Link>
            </div>
            <PasswordInput id="password" autoComplete="current-password" aria-invalid={!!errors.password} {...form.register("password")} />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Spinner />} Sign in
          </Button>
        </FieldGroup>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to Pulsera?{" "}
        <Link
          href={next === "/dashboard" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
