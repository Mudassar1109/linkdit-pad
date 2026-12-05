import { create } from "zustand";
import type { AuthSession, AuthUser } from "@/lib/auth/client";
import { supabase } from "@/lib/auth/client";

type AuthStatus = "loading" | "signed-out" | "signed-in" | "unconfigured";

export interface AccountSubscription {
  plan_key: string;
  status: string;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
}

interface AuthState {
  status: AuthStatus;
  session: AuthSession | null;
  user: AuthUser | null;
  subscription: AccountSubscription | null;
  entitlements: string[];
  isAccountOpen: boolean;
  error: string | null;
  setSession: (session: AuthSession | null) => void;
  setError: (error: string | null) => void;
  openAccount: () => void;
  closeAccount: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  status: supabase ? "loading" : "unconfigured",
  session: null,
  user: null,
  subscription: null,
  entitlements: [],
  isAccountOpen: false,
  error: null,

  setSession: (session) => {
    const user = session?.user ?? null;
    set({
      session,
      user,
      subscription: null,
      entitlements: [],
      status: session ? "signed-in" : "signed-out",
      error: null,
    });
    if (!session || !supabase) return;
    const userId = session.user.id;
    void Promise.all([
      supabase
        .from("subscriptions")
        .select("plan_key,status,current_period_end,trial_end,cancel_at_period_end")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("entitlement_grants")
        .select("entitlement_key,expires_at,revoked_at")
        .eq("user_id", userId)
        .is("revoked_at", null),
    ]).then(([subscriptionResult, grantsResult]) => {
      if (useAuthStore.getState().user?.id !== userId) return;
      if (subscriptionResult.error) {
        set({ error: subscriptionResult.error.message });
      } else {
        set({ subscription: subscriptionResult.data as AccountSubscription | null });
      }
      if (!grantsResult.error) {
        const now = Date.now();
        set({
          entitlements: (grantsResult.data ?? [])
            .filter((grant) => !grant.expires_at || new Date(grant.expires_at).getTime() > now)
            .map((grant) => grant.entitlement_key),
        });
      }
    }).catch(() => {
      // Account sign-in remains available if optional plan metadata is unavailable.
    });
  },
  setError: (error) => set({ error }),
  openAccount: () => set({ isAccountOpen: true, error: null }),
  closeAccount: () => set({ isAccountOpen: false, error: null }),

  signIn: async (email, password) => {
    if (!supabase) throw new Error("Authentication is not configured. Add the Supabase environment variables.");
    set({ error: null });
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    set({ session: data.session, user: data.user, status: "signed-in", isAccountOpen: false });
  },

  signUp: async (email, password, fullName) => {
    if (!supabase) throw new Error("Authentication is not configured. Add the Supabase environment variables.");
    set({ error: null });
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    if (error) throw error;
    if (data.session) {
      set({ session: data.session, user: data.user, status: "signed-in", isAccountOpen: false });
    } else {
      set({ error: "Check your email to confirm your account, then sign in here." });
    }
  },

  signInWithGoogle: async () => {
    if (!supabase) throw new Error("Authentication is not configured. Add the Supabase environment variables.");
    set({ error: null });
    const isTauri = Boolean((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
    const redirectTo = isTauri
      ? "typodocs://auth-callback"
      : "https://www.typodocs.online/account";
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: isTauri },
    });
    if (error) throw error;
    if (isTauri && data.url) {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(data.url);
    }
  },

  resetPassword: async (email) => {
    if (!supabase) throw new Error("Authentication is not configured. Add the Supabase environment variables.");
    set({ error: null });
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: "https://www.typodocs.online/reset-password",
    });
    if (error) throw error;
    set({ error: "Password reset instructions have been sent to your email." });
  },

  signOut: async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    set({ session: null, user: null, subscription: null, entitlements: [], status: "signed-out", isAccountOpen: false, error: null });
  },
}));
