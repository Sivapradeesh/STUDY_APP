"use client";

import { useQuery } from "@tanstack/react-query";
import { Fingerprint, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useUserId } from "@/features/auth/auth-provider";
import { SettingsCard } from "@/features/settings/settings-card";
import { AppLockError, createAppLockCredential, isAppLockSupported, lockNow, LOCK_AFTER_OPTIONS, writeAppLock } from "./app-lock";
import { useAppLock } from "./app-lock-screen";

export function AppLockSettings() {
  const userId = useUserId();
  const config = useAppLock(userId);
  const supported = useQuery({ queryKey: ["app-lock-supported"], queryFn: isAppLockSupported, staleTime: Infinity, gcTime: Infinity });
  const [busy, setBusy] = useState(false);

  async function turnOn() {
    setBusy(true);
    try {
      const credentialId = await createAppLockCredential();
      writeAppLock(userId, { credentialId, lockAfterMinutes: 5 });
      toast.success("App lock is on for this device");
    } catch (error) {
      toast.error(error instanceof AppLockError ? error.message : "App lock couldn't be set up on this device.");
    } finally {
      setBusy(false);
    }
  }

  function turnOff() {
    writeAppLock(userId, null);
    toast.success("App lock is off for this device");
  }

  return (
    <SettingsCard
      title={
        <span className="flex items-center gap-2">
          App lock on this device {config && <Badge variant="secondary">On</Badge>}
        </span>
      }
      description="Ask for your fingerprint, face or device PIN before Pulsera opens on this device and when you come back to it. It's a privacy screen for this device only: it doesn't replace your password, and signing out turns it off. Your fingerprint or face never leaves your device."
    >
      {config ? (
        <div className="space-y-4">
          <Field className="max-w-xs">
            <FieldLabel htmlFor="app-lock-after">Lock again</FieldLabel>
            <Select
              value={String(config.lockAfterMinutes)}
              onValueChange={(value) => writeAppLock(userId, { ...config, lockAfterMinutes: Number(value) })}
            >
              <SelectTrigger id="app-lock-after">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCK_AFTER_OPTIONS.map((o) => (
                  <SelectItem key={o.minutes} value={String(o.minutes)}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={lockNow}>
              <Lock /> Lock now
            </Button>
            <Button variant="ghost" onClick={turnOff}>
              Turn off
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Your device may list this as a passkey called “Pulsera app lock”. Deleting it there means you&apos;ll need to sign out and back in to open Pulsera.</p>
        </div>
      ) : supported.isPending ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Checking this device…
        </p>
      ) : supported.data ? (
        <Button variant="outline" onClick={() => void turnOn()} disabled={busy}>
          {busy ? <Spinner /> : <Fingerprint />} Turn on app lock
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          This browser or device can&apos;t check a fingerprint, face or PIN for websites, so app lock isn&apos;t available here. It works in up-to-date browsers on devices with Touch ID, Face ID, Windows Hello or an Android screen lock.
        </p>
      )}
    </SettingsCard>
  );
}
