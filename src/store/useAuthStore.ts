import { create } from "zustand";
import type { AuthSession, AuthUser } from "@/lib/auth/client";
import { supabase } from "@/lib/auth/client";

type AuthStatus = "loading" | "signed-out" | "signed-in" | "unconfigured";

interface AuthState {
  status: AuthStatus;
  session: AuthSession | null;
  user: AuthUser | null;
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
  isAccountOpen: false,
  error: null,

  setSession: (session) =>
    set({
      session,
      user: session?.user ?? null,
      status: session ? "signed-in" : "signed-out",
      error: null,
    }),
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
    set({ session: null, user: null, status: "signed-out", isAccountOpen: false, error: null });
  },
}));
