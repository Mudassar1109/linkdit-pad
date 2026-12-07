import { createClient, type Session, type User } from "@supabase/supabase-js";
import { isTauri } from "@tauri-apps/api/core";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://mxpxsafdaezzntogcqby.supabase.co";
// Supabase publishable keys are designed for browser/desktop clients. The
// CI-built Windows installer has no Vercel environment injection, so retain a
// safe public fallback while allowing local/preview builds to override it.
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  "sb_publishable_62SsAQOdwIxA-Hpk8nP7Qg_MN1uS0Hr";

export const authConfigReady = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/**
 * Tauri opens OAuth in the system browser and receives the callback through a
 * custom protocol. Keep Supabase's short-lived PKCE verifier only in the
 * persistent Tauri store so stale WebView values cannot shadow it after a
 * process hand-off. Session tokens remain in WebView localStorage.
 */
const createDesktopAuthStorage = () => {
  const getStore = async () => {
    const { load } = await import("@tauri-apps/plugin-store");
    return load("typodocs-auth.json", { autoSave: false });
  };

  const isPkceVerifier = (key: string) => key.endsWith("-code-verifier");

  return {
    getItem: async (key: string): Promise<string | null> => {
      if (!isPkceVerifier(key)) {
        return window.localStorage.getItem(key);
      }

      // The Tauri store is the single source of truth for the verifier so a
      // stale WebView value can never override the verifier from this login.
      const store = await getStore();
      const value = await store.get<string>(key);
      return typeof value === "string" ? value : null;
    },

    setItem: async (key: string, value: string): Promise<void> => {
      if (!isPkceVerifier(key)) {
        window.localStorage.setItem(key, value);
        return;
      }

      const store = await getStore();
      await store.set(key, value);
      await store.save();
    },

    removeItem: async (key: string): Promise<void> => {
      if (!isPkceVerifier(key)) {
        window.localStorage.removeItem(key);
        return;
      }

      const store = await getStore();
      await store.delete(key);
      await store.save();
    },
  };
};

const authStorage = isTauri() ? createDesktopAuthStorage() : window.localStorage;

export const supabase = authConfigReady
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY!, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: authStorage,
        storageKey: "typodocs-shared-auth",
      },
    })
  : null;

export type AuthUser = User;
export type AuthSession = Session;

export function getDisplayName(user: User): string {
  const metadata = user.user_metadata ?? {};
  return (
    metadata.full_name ||
    metadata.name ||
    metadata.display_name ||
    user.email?.split("@")[0] ||
    "TypoDocs user"
  );
}

export function getAvatarUrl(user: User): string | null {
  const metadata = user.user_metadata ?? {};
  return metadata.avatar_url || metadata.picture || null;
}

export function getOAuthCallbackUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "typodocs:" || url.hostname !== "auth-callback") return null;
    return url.searchParams.get("code");
  } catch {
    return null;
  }
}
