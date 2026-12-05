import { createClient, type Session, type User } from "@supabase/supabase-js";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://mxpxsafdaezzntogcqby.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const authConfigReady = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = authConfigReady
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY!, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: window.localStorage,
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
