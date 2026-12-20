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
  // Keep one Store handle for the whole Supabase client lifecycle. Loading a
  // fresh Store instance for each get/set can race during OAuth callback
  // hand-off and make the verifier appear missing.
  let storePromise: Promise<Awaited<ReturnType<typeof import("@tauri-apps/plugin-store").load>>> | null = null;
  const getStore = async () => {
    if (!storePromise) {
      const { load } = await import("@tauri-apps/plugin-store");
      storePromise = load("typodocs-auth.json", { autoSave: true });
    }
    return storePromise;
  };

  const isPkceVerifier = (key: string) => key.endsWith("-code-verifier");

  return {
    getItem: async (key: string): Promise<string | null> => {
      if (!isPkceVerifier(key)) return window.localStorage.getItem(key);

      // Read persistent Tauri storage first, then migrate a verifier written by
      // an earlier build (or a WebView-only auth start) from localStorage.
      const store = await getStore();
      const stored = await store.get<string>(key);
      if (typeof stored === "string" && stored.length > 0) return stored;

      const legacy = window.localStorage.getItem(key);
      if (legacy) {
        await store.set(key, legacy);
        await store.save();
      }
      return legacy;
    },

    setItem: async (key: string, value: string): Promise<void> => {
      if (!isPkceVerifier(key)) {
        window.localStorage.setItem(key, value);
        return;
      }

      // Dual-write during the transition so both the WebView and the native
      // callback path can recover the same PKCE verifier.
      window.localStorage.setItem(key, value);
      const store = await getStore();
      await store.set(key, value);
      await store.save();
    },

    removeItem: async (key: string): Promise<void> => {
      if (!isPkceVerifier(key)) {
        window.localStorage.removeItem(key);
        return;
      }

      window.localStorage.removeItem(key);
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
