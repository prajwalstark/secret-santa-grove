import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isOrganizerEmail } from "@/lib/organizer";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Organizer sign in — Secret Santa Draw" },
      { name: "description", content: "Sign in to organize your Secret Santa exchange." },
      { property: "og:title", content: "Organizer sign in — Secret Santa Draw" },
      { property: "og:description", content: "Sign in to organize your Secret Santa exchange." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

const NOT_ALLOWED = "This Secret Santa is private. Only the organizer's email can sign in.";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!isOrganizerEmail(email)) return setMsg({ kind: "error", text: NOT_ALLOWED });
    setBusy(true);
    try {
      if (mode === "up") {
        const { error } = await supabase.auth.signUp({
          email: email.trim(), password, options: { emailRedirectTo: window.location.origin + "/auth" },
        });
        if (error) throw error;
        setMsg({ kind: "info", text: "Check your inbox and confirm your email, then sign in." });
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        if (!isOrganizerEmail(data.user.email) || !data.user.email_confirmed_at) {
          await supabase.auth.signOut();
          return setMsg({ kind: "error", text: data.user.email_confirmed_at ? NOT_ALLOWED : "Please confirm your email first." });
        }
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : "Something went wrong.";
      setMsg({ kind: "error", text: /sign-up is closed|database error/i.test(text) ? NOT_ALLOWED : text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bg-scene grid min-h-screen place-items-center px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
        <h1 className="text-3xl font-semibold">{mode === "in" ? "Organizer sign in" : "Create organizer account"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Participants don't need an account — they use their secret link.</p>
        <div className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} required className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {msg && (
            <p role={msg.kind === "error" ? "alert" : "status"} className={msg.kind === "error" ? "text-sm text-destructive" : "text-sm text-success"}>
              {msg.text}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-11 w-full text-base">
            {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
          </Button>
          <Button type="button" variant="ghost" className="h-11 w-full" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
            {mode === "in" ? "First time? Create the organizer account" : "Already have an account? Sign in"}
          </Button>
        </div>
      </form>
    </main>
  );
}
