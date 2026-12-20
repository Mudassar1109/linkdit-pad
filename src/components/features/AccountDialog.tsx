import { useState } from "react";
import { CheckCircle2, CircleUserRound, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/useAuthStore";
import { getAvatarUrl, getDisplayName } from "@/lib/auth/client";

type Mode = "signin" | "signup" | "reset";

export function AccountDialog() {
  const { isAccountOpen, closeAccount, user, status, error, subscription, entitlements, setError, signIn, signUp, signInWithGoogle, resetPassword, signOut } = useAuthStore();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await action(); } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  };

  const submit = () => run(async () => {
    if (mode === "signup") await signUp(email, password, fullName);
    else if (mode === "reset") await resetPassword(email);
    else await signIn(email, password);
  });

  const avatar = user ? getAvatarUrl(user) : null;
  const displayName = user ? getDisplayName(user) : "";

  return (
    <Dialog open={isAccountOpen} onOpenChange={(open) => !open && closeAccount()}>
      <DialogContent className="max-h-[88vh] max-w-md overflow-y-auto">
        {user ? (
          <>
            <DialogHeader>
              <div className="mb-3 flex justify-center">
                {avatar ? <img src={avatar} alt="" className="h-16 w-16 rounded-full border border-border object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary"><CircleUserRound size={32} /></div>}
              </div>
              <DialogTitle className="text-center">Your TypoDocs account</DialogTitle>
              <DialogDescription className="text-center">Signed in with your website account.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <div className="font-semibold text-foreground">{displayName}</div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Mail size={15} />{user.email}</div>
              <div className="flex items-center gap-2 text-xs text-emerald-500"><CheckCircle2 size={14} /> Account connected</div>
            </div>
            <div className="rounded-lg border border-border p-3 text-sm">
              <div className="mb-2 flex items-center gap-2 font-medium text-foreground"><ShieldCheck size={14} /> Website subscription</div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold capitalize">{subscription?.plan_key ?? "Free"} plan</span>
                <span className="rounded-full bg-muted px-2 py-1 text-xs capitalize text-muted-foreground">{subscription?.status ?? "No paid subscription"}</span>
              </div>
              {subscription?.current_period_end && <p className="mt-2 text-xs text-muted-foreground">Current period ends {new Date(subscription.current_period_end).toLocaleDateString()}</p>}
              {subscription?.cancel_at_period_end && <p className="mt-1 text-xs text-amber-600">Cancellation is scheduled for the end of this billing period.</p>}
              <p className="mt-2 text-xs text-muted-foreground">Synced from the same Supabase account used by the TypoDocs website.</p>
              {entitlements.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{entitlements.map((key) => <span key={key} className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">{key}</span>)}</div>}
            </div>
            <Button variant="outline" className="w-full" disabled={busy} onClick={() => run(signOut)}><LogOut size={15} className="mr-2" />Sign out</Button>
          </>
        ) : (
          <>
            <DialogHeader>
              <div className="mb-2 flex justify-center"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary"><UserRound size={24} /></div></div>
              <DialogTitle className="text-center">{mode === "signup" ? "Create your TypoDocs account" : mode === "reset" ? "Reset your password" : "Welcome to TypoDocs"}</DialogTitle>
              <DialogDescription className="text-center">Use the same account you use on typodocs.online.</DialogDescription>
            </DialogHeader>
            {status === "unconfigured" && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-600">Authentication setup is incomplete. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your local environment.</p>}
            <div className="space-y-3">
              {mode === "signup" && <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" autoComplete="name" className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary" />}
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email address" autoComplete="email" className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
              {mode !== "reset" && <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Password" autoComplete={mode === "signup" ? "new-password" : "current-password"} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary" />}
              {error && <p role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">{error}</p>}
              <Button className="w-full" disabled={busy || status === "unconfigured" || !email.trim() || (mode !== "reset" && password.length < 6) || (mode === "signup" && !fullName.trim())} onClick={submit}>
                {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset email" : "Sign in"}
              </Button>
              {mode === "signin" && <Button variant="outline" className="w-full" disabled={busy || status === "unconfigured"} onClick={() => run(signInWithGoogle)}>Continue with Google</Button>}
              <div className="flex flex-wrap justify-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                {mode !== "signin" && <button onClick={() => { setMode("signin"); setError(null); }} className="hover:text-foreground">Back to sign in</button>}
                {mode === "signin" && <><button onClick={() => { setMode("signup"); setError(null); }} className="hover:text-foreground">Create account</button><button onClick={() => { setMode("reset"); setError(null); }} className="hover:text-foreground">Forgot password?</button></>}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
