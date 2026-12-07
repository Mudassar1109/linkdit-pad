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

const isSubscriptionEntitled = (subscription: AccountSubscription | null): boolean => {
  if (!subscription) return false;
  if (!["active", "trialing"].includes(subscription.status)) return false;
  const end = subscription.status === "trialing"
    ? subscription.trial_end ?? subscription.current_period_end
    : subscription.current_period_end;
  return !end || new Date(end).getTime() > Date.now();
};

export const useAuthStore = create<AuthState>((set, get) => ({
  status: supabase ? "loading" : "unconfigured",
  session: null,
  user: null,
  subscription: null,
  entitlements: [],
  isAccountOpen: false,
  error: null,

  refreshEntitlements: async () => {
    const current = get();
    const userId = current.user?.id;
    if (!supabase || !userId) {
      set({ subscription: null, entitlements: [] });
      return;
    }

    const [subscriptionResult, grantResult] = await Promise.all([
      supabase.from("subscriptions")
        .select("plan_key,status,current_period_end,trial_end,cancel_at_period_end,created_at")
        .eq("user_id", userId)
        .in("status", ["active", "trialing"])
        .order("created_at", { ascending: false })
        .limit(20),
      supabase.from("entitlement_grants")
        .select("entitlement_key,expires_at,revoked_at")
        .eq("user_id", userId)
        .is("revoked_at", null),
    ]);

    if (get().user?.id !== userId) return;
    if (subscriptionResult.error) throw subscriptionResult.error;
    if (grantResult.error) throw grantResult.error;

    const eligibleSubscriptions = ((subscriptionResult.data ?? []) as AccountSubscription[])
      .filter((item) => isSubscriptionEntitled(item));
    const subscription = eligibleSubscriptions[0] ?? null;
    const grants = (grantResult.data ?? [])
      .filter((grant) => !grant.expires_at || new Date(grant.expires_at).getTime() > Date.now())
      .map((grant) => grant.entitlement_key);

    // Users without a currently entitled paid subscription are on the Free plan.
    // Load its plan-level entitlements too; otherwise a new/Free account receives
    // only individual grants and can incorrectly appear to have no Free features.
    const eligiblePlanKeys = [...new Set(eligibleSubscriptions.map((item) => item.plan_key).filter(Boolean))];
    const planKeysToLoad = eligiblePlanKeys.length > 0 ? eligiblePlanKeys : ["free"];
    let planEntitlements: string[] = [];
    if (planKeysToLoad.length > 0) {
      const { data, error } = await supabase.from("plan_entitlements")
        .select("entitlement_key")
        .in("plan_key", planKeysToLoad);
      if (error) throw error;
      planEntitlements = (data ?? []).map((item) => item.entitlement_key);
    }

    if (get().user?.id !== userId) return;
    set({
      subscription,
      entitlements: [...new Set([...grants, ...planEntitlements])],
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