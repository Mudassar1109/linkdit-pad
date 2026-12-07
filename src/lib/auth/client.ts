import { createClient, type Session, type User } from "@supabase/supabase-js";
import { isTauri } from "@tauri-apps/api/core";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://mxpxsafdaezzntogcqby.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const authConfigReady = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/**
 * Tauri opens OAuth in the system browser and receives the callback through a
 * custom protocol. Keep Supabase's short-lived PKCE verifier in the app's
 * persistent store as well as WebView localStorage so it survives WebView
 * reloads/process hand-offs. Session tokens remain in localStorage.
 */
const createDesktopAuthStorage = () => {
  const getStore = async () => {
    const { load } = await import("@tauri-apps/plugin-store");
    return load("typodocs-auth.json", { autoSave: false });
  };

  return {
    getItem: async (key: string): Promise<string | null> => {
      const isPkceVerifier = key.endsWith("-code-verifier");

      try {
        const localValue = window.localStorage.getItem(key);
        if (localValue !== null) return localValue;
      } catch {
        // Continue to the persistent Tauri store for the PKCE verifier.
      }

      if (!isPkceVerifier) return null;

      try {
        const store = await getStore();
        const persistedValue = await store.get<string>(key);
        if (typeof persistedValue !== "string") return null;

        try {
          window.localStorage.setItem(key, persistedValue);
        } catch {
          // The persistent store remains the source of recovery.
        }
        return persistedValue;
      } catch {
        return null;
      }
    },

    setItem: async (key: string, value: string): Promise<void> => {
      if (!key.endsWith("-code-verifier")) {
        window.localStorage.setItem(key, value);
        return;
      }

      let persisted = false;
      try {
        const store = await getStore();
        await store.set(key, value);
        await store.save();
        persisted = true;
      } catch {
        // WebView localStorage is the fallback if the Tauri store is unavailable.
      }

      try {
        window.localStorage.setItem(key, value);
        persisted = true;
      } catch {
        // Do not fail if the persistent Tauri store already saved the verifier.
      }

      if (!persisted) {
        throw new Error("Could not persist the Google sign-in PKCE verifier.");
      }
    },

    removeItem: async (key: string): Promise<void> => {
      if (!key.endsWith("-code-verifier")) {
        window.localStorage.removeItem(key);
        return;
      }

      let removed = false;
      try {
        window.localStorage.removeItem(key);
        removed = true;
      } catch {
        // Continue to clear the persistent copy.
      }

      try {
        const store = await getStore();
        await store.delete(key);
        await store.save();
        removed = true;
      } catch {
        // WebView localStorage may still have removed the verifier.
      }

      if (!removed) {
        throw new Error("Could not clear the Google sign-in PKCE verifier.");
      }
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
