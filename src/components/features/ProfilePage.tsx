import { useEffect, useState } from "react";
import {
  ArrowLeft, Check, CircleUserRound, CreditCard,
  KeyRound, LogOut, Mail, Monitor, ShieldCheck, UserRound, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/useAuthStore";
import { getAvatarUrl, getDisplayName, supabase } from "@/lib/auth/client";
import { useThemeStore } from "@/store/useThemeStore";
import { useSettingsStore } from "@/store/useSettingsStore";

interface ProfilePageProps {
  onClose: () => void;
  onSignIn: () => void;
}

type ProfileSection = "profile" | "security" | "subscription" | "preferences" | "privacy";

const SECTIONS: { id: ProfileSection; label: string; icon: typeof UserRound }[] = [
  { id: "profile", label: "Personal information", icon: UserRound },
  { id: "security", label: "Sign-in & security", icon: KeyRound },
  { id: "subscription", label: "Plan & entitlements", icon: CreditCard },
  { id: "preferences", label: "App preferences", icon: Monitor },
  { id: "privacy", label: "Privacy & data", icon: ShieldCheck },
];

export function ProfilePage({ onClose, onSignIn }: ProfilePageProps) {
  const { user, status, subscription, entitlements, signOut, updatePassword } = useAuthStore();
  const themeMode = useThemeStore((s) => s.themeMode);
  const setThemeMode = useThemeStore((s) => s.setThemeMode);
  const general = useSettingsStore((s) => s.general);
  const setGeneral = useSettingsStore((s) => s.setGeneral);
  const [section, setSection] = useState<ProfileSection>("profile");
  const [name, setName] = useState(user ? getDisplayName(user) : "");
  const [avatarUrl, setAvatarUrl] = useState(user ? getAvatarUrl(user) ?? "" : "");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setName(user ? getDisplayName(user) : "");
    setAvatarUrl(user ? getAvatarUrl(user) ?? "" : "");
  }, [user?.id, user?.user_metadata?.full_name, user?.user_metadata?.name, user?.user_metadata?.avatar_url]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(""); setNotice("");
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  };

  const saveProfile = () => run(async () => {
    if (!supabase || !user) throw new Error("Sign in to update your profile.");
    const { error: updateError } = await supabase.auth.updateUser({
      data: { full_name: name.trim(), avatar_url: avatarUrl.trim() || null },
    });
    if (updateError) throw updateError;
    setNotice("Profile information saved.");
  });

  const changePassword = () => run(async () => {
    if (!user) throw new Error("Sign in to change your password.");
    if (newPassword.length < 8) throw new Error("Use at least 8 characters for your new password.");
    await updatePassword(newPassword);
    setNewPassword("");
    setNotice("Password updated successfully.");
  });

  const avatar = user ? getAvatarUrl(user) : null;
  const initials = user ? getDisplayName(user).slice(0, 1).toUpperCase() : "T";

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Back to workspace"><ArrowLeft size={18} /></Button>
          <div><p className="text-sm font-semibold">Account & Profile</p><p className="text-[11px] text-muted-foreground">Manage your TypoDocs account</p></div>
        </div>
        <Button variant="outline" size="sm" onClick={onClose}><X size={14} className="mr-1.5" />Close</Button>
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1 min-h-0 gap-6 overflow-hidden px-5 py-6">
        <aside className="hidden w-64 shrink-0 flex-col gap-1 md:flex">
          <div className="mb-4 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
              {avatar ? <img src={avatar} alt="" className="h-11 w-11 rounded-full object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold">{initials}</div>}
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{user ? getDisplayName(user) : "Guest account"}</p><p className="truncate text-xs text-muted-foreground">{user?.email ?? "Not signed in"}</p></div>
            </div>
          </div>
          {SECTIONS.map((item) => <button key={item.id} onClick={() => setSection(item.id)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${section === item.id ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><item.icon size={16} />{item.label}</button>)}
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto rounded-xl border border-border bg-card p-5 md:p-7">
          <div className="mb-6"><h1 className="text-xl font-semibold">{SECTIONS.find((item) => item.id === section)?.label}</h1><p className="mt-1 text-sm text-muted-foreground">Your account settings are stored securely with your TypoDocs account.</p></div>
          {!user ? <div className="rounded-xl border border-dashed border-border p-8 text-center"><CircleUserRound className="mx-auto mb-3 text-muted-foreground" size={34} /><h2 className="font-semibold">Sign in to manage your account</h2><p className="mt-1 text-sm text-muted-foreground">Your website and desktop app use the same account.</p><Button className="mt-4" onClick={onSignIn}>Sign in / Create account</Button><p className="mt-3 text-xs text-muted-foreground">Authentication status: {status}</p></div> : (
            <>
              {section === "profile" && <div className="max-w-xl space-y-5">
                <div className="flex items-center gap-4"><div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-muted text-xl font-semibold">{avatarUrl ? <img src={avatarUrl} alt="Profile preview" className="h-full w-full object-cover" /> : initials}</div><div><p className="text-sm font-medium">Profile photo</p><p className="text-xs text-muted-foreground">Use a public image URL for your avatar.</p></div></div>
                <label className="block text-sm font-medium">Display name<input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" maxLength={80} /></label>
                <label className="block text-sm font-medium">Avatar image URL<input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://example.com/avatar.png" className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" /></label>
                <div className="rounded-lg bg-muted/40 p-3 text-sm"><div className="flex items-center gap-2"><Mail size={15} />{user.email}</div><p className="mt-1 text-xs text-muted-foreground">Email address is managed by your sign-in provider.</p></div>
                <Button onClick={saveProfile} disabled={busy || !name.trim()}><Check size={15} className="mr-2" />Save changes</Button>
              </div>}
              {section === "security" && <div className="max-w-xl space-y-5"><div className="rounded-lg border border-border p-4"><p className="font-medium">Password</p><p className="mt-1 text-xs text-muted-foreground">Set a new password for email/password sign-in.</p><input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+ characters)" autoComplete="new-password" className="mt-3 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" /><Button className="mt-3" onClick={changePassword} disabled={busy || newPassword.length < 8}>Update password</Button></div><div className="rounded-lg border border-border p-4"><p className="font-medium">Account identity</p><p className="mt-1 text-sm text-muted-foreground">Signed in as {user.email}. Your session is shared with the TypoDocs website.</p></div></div>}
              {section === "subscription" && <div className="max-w-xl space-y-4"><div className="rounded-xl border border-border p-5"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Current plan</p><p className="mt-2 text-2xl font-semibold capitalize">{subscription?.plan_key ?? "Free"}</p><p className="mt-1 text-sm text-muted-foreground">{subscription?.status ?? "No active paid subscription"}</p>{subscription?.current_period_end && <p className="mt-3 text-xs text-muted-foreground">Period ends {new Date(subscription.current_period_end).toLocaleDateString()}</p>}{subscription?.cancel_at_period_end && <p className="mt-2 text-sm text-amber-600">Cancellation scheduled at period end.</p>}</div><div><h3 className="mb-2 text-sm font-semibold">Active entitlements</h3>{entitlements.length ? <div className="flex flex-wrap gap-2">{entitlements.map((key) => <span key={key} className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs">{key}</span>)}</div> : <p className="text-sm text-muted-foreground">No premium entitlements are currently active.</p>}</div><p className="text-xs text-muted-foreground">Plan changes and billing are managed through the TypoDocs website.</p></div>}
              {section === "preferences" && <div className="max-w-xl space-y-4"><label className="block text-sm font-medium">Appearance<select value={themeMode} onChange={(e) => setThemeMode(e.target.value as "light" | "dark" | "system")} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 font-normal"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label className="flex items-center justify-between rounded-lg border border-border p-3 text-sm"><span><span className="block font-medium">Anonymous usage diagnostics</span><span className="text-xs text-muted-foreground">Help improve TypoDocs by sharing anonymous usage diagnostics</span></span><input type="checkbox" checked={general.telemetry} onChange={(e) => setGeneral({ telemetry: e.target.checked })} /></label></div>}
              {section === "privacy" && <div className="max-w-xl space-y-4"><div className="rounded-lg border border-border p-4"><div className="flex items-center gap-2 font-medium"><ShieldCheck size={17} />Your account data</div><p className="mt-2 text-sm text-muted-foreground">Your account profile and subscription are synced through Supabase. Documents remain in the app's local document storage unless you explicitly use a sync feature.</p></div><Button variant="outline" onClick={() => run(async () => { await signOut(); onClose(); })} disabled={busy}><LogOut size={15} className="mr-2" />Sign out</Button></div>}
            </>
          )}
          {error && <p role="alert" className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
        </main>
      </div>
    </div>
  );
}
