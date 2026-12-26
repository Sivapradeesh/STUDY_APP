"use client";

import type { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";

import { clearLocalUserData } from "@/lib/offline/local-data";
import { getSupabase } from "@/lib/supabase/client";

type AuthState = {
  status: "loading" | "signed-in" | "signed-out";
  session: Session | null;
  user: User | null;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading", session: null, user: null });

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setState({
        status: data.session ? "signed-in" : "signed-out",
        session: data.session,
        user: data.session?.user ?? null,
      });
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setState({ status: session ? "signed-in" : "signed-out", session, user: session?.user ?? null });
      if (event === "SIGNED_OUT") {
        // Nothing from the previous account may survive in memory or on the device.
        queryClient.clear();
        void clearLocalUserData();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo(() => state, [state]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** The signed-in user's id. Only call below the app shell, which guarantees a session. */
export function useUserId(): string {
  const { user } = useAuth();
  if (!user) throw new Error("useUserId called without a signed-in user");
  return user.id;
}
