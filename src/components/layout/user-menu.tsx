"use client";

import { LogOut, Moon, Settings, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useState } from "react";
import { toast } from "sonner";

import { flushAll } from "@/lib/offline/note-sync";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/features/auth/auth-provider";
import { useAvatarUrl, useProfile } from "@/hooks/use-profile";
import { getSupabase } from "@/lib/supabase/client";
import { initials } from "@/lib/utilities/format";

export function UserMenu() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const avatarUrl = useAvatarUrl(profile);
  const { resolvedTheme, setTheme } = useAppTheme();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const name = profile?.full_name || user?.email?.split("@")[0] || "Student";

  async function signOut(force = false) {
    setSigningOut(true);
    if (!force && user) {
      // Signing out clears this device, so save offline note edits first.
      const { remaining } = await flushAll(user.id);
      if (remaining > 0) {
        setSigningOut(false);
        toast.warning(`${remaining} note change${remaining === 1 ? " hasn't" : "s haven't"} been saved to your account yet`, {
          description: "Connect to the internet so they can be saved. Signing out now removes them from this device.",
          duration: 15_000,
          action: { label: "Sign out anyway", onClick: () => void signOut(true) },
        });
        return;
      }
    }
    const { error } = await getSupabase().auth.signOut();
    if (error) {
      setSigningOut(false);
      toast.error("Couldn't sign out. Check your connection and try again.");
      return;
    }
    router.replace("/login");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
          <Avatar className="size-8">
            {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
            <AvatarFallback className="bg-primary/12 text-xs font-semibold text-primary">{initials(name)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium">{name}</div>
          <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/settings">
              <UserRound /> Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/settings/preferences">
              <Settings /> Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="sm:hidden">
            {resolvedTheme === "dark" ? <Sun /> : <Moon />} {resolvedTheme === "dark" ? "Light mode" : "Dark mode"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()} disabled={signingOut} variant="destructive">
          <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
