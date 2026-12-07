import { create } from "zustand";
import type { AuthSession, AuthUser } from "@/lib/auth/client";
import { isTauri } from "@tauri-apps/api/core";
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
  refreshEntitlements: () => Promise<void>;
  setError: (error: string | null) => void;
  openAccount: () => void;
  closeAccount: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
}

interface EntitlementSnapshot {
  plan_key: string;
  entitlements: string[] | null;
  subscription: AccountSubscription | null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: supabase ? "loading" : "unconfigured",
  session: null,
  user: null,
  subscription: null,
  entitlements: [],
  isAccountOpen: false,
  error: null,

  refreshEntitlements: async () => {
    const userId = get().user?.id;
    if (!supabase || !userId) {
      set({ subscription: null, entitlements: [] });
      return;
    }

    // Use the same server-authoritative snapshot as the website. Do not infer
    // Pro from client-readable subscription rows: the database also checks
    // webhook verification, paid-through expiry and trial expiry.
    const { data, error } = await supabase.rpc("entitlement_snapshot");
    if (error) throw error;

    const snapshot = data as unknown as EntitlementSnapshot;
    if (get().user?.id !== userId) return;

    const hasPaidPlan = Boolean(snapshot?.plan_key && snapshot.plan_key !== "free");
    set({
      subscription: hasPaidPlan ? snapshot.subscription ?? null : null,
      entitlements: Array.isArray(snapshot?.entitlements)
        ? [...new Set(snapshot.entitlements)]
        : [],
      error: null,
    });
  },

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
    if (session) {
      void get().refreshEntitlements().catch((error: unknown) => {
        set({ error: error instanceof Error ? error.message : "Could not refresh subscription access." });
      });
    }
  },
  setError: (error) => set({ error }),
  openAccount: () => set({ isAccountOpen: true, error: null }),
  closeAccount: () => set({ isAccountOpen: false, error: null }),

  signIn: async (email, password) => {
    if (!supabase) throw new Error("Authentication is not configured. Add the Supabase environment variables.");
    set({ error: null });
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    get().setSession(data.session);
    set({ isAccountOpen: false });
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
      get().setSession(data.session);
      set({ isAccountOpen: false });
    } else {
      set({ error: "Check your email to confirm your account, then sign in here." });
    }
  },

  signInWithGoogle: async () => {
    if (!supabase) throw new Error("Authentication is not configured. Add the Supabase environment variables.");
    set({ error: null });
    const runningInDesktop = isTauri();
    const redirectTo = runningInDesktop ? "typodocs://auth-callback" : "https://www.typodocs.online/account";
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: runningInDesktop },
    });
    if (error) throw error;
    if (runningInDesktop && data.url) {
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

  updatePassword: async (password) => {
    if (!supabase) throw new Error("Authentication is not configured.");
    if (!get().session) throw new Error("Sign in again before changing your password.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },
}));