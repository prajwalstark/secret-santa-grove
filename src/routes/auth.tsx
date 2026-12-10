import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  isOrganizerEmail,
  loginEmail,
  normalizeUsername,
  passwordError,
  usernameError,
  usernameToEmail,
} from "@/lib/username";
import { createOrganizerAccount } from "@/lib/organizers.functions";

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

const BAD_LOGIN = "Wrong username or password.";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [login, setLogin] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function switchTo(next: "in" | "up") {
    setMode(next);
    setError("");
    setPassword("");
    setConfirm("");
  }

  async function signIn(email: string, pw: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error)
      throw new Error(/invalid login credentials/i.test(error.message) ? BAD_LOGIN : error.message);
    if (!isOrganizerEmail(data.user.email) || !data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      throw new Error(
        data.user.email_confirmed_at
          ? "This account can't organize exchanges."
          : "Please confirm your email first.",
      );
    }
    await navigate({ to: "/dashboard", replace: true });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "up") {
      const problem =
        usernameError(username) ??
        passwordError(password) ??
        (password !== confirm ? "The two passwords don't match." : null);
      if (problem) return setError(problem);
    } else if (!login.trim() || !password) {
      return setError("Enter your username or email and your password.");
    }
    setBusy(true);
    try {
      if (mode === "up") {
        const result = await createOrganizerAccount({
          data: { username: normalizeUsername(username), password },
        });
        if (!result.ok) throw new Error(result.error);
        await signIn(usernameToEmail(username), password);
      } else {
        await signIn(loginEmail(login), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const tab = (value: "in" | "up", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      aria-controls="auth-panel"
      id={`tab-${value}`}
      onClick={() => switchTo(value)}
      className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-medium transition-colors ${mode === value ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
    >
      {label}
    </button>
  );

  return (
    <main className="bg-scene grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-card-foreground shadow-[0_8px_24px_rgb(0_0_0/0.25)]">
        <h1 className="text-4xl">
          {mode === "in" ? "Organizer sign in" : "Create organizer account"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Participants don't need an account — they use their secret link.
        </p>
        <div
          role="tablist"
          aria-label="Sign in or create an account"
          className="mt-5 flex gap-1 rounded-xl border border-border p-1"
        >
          {tab("in", "Sign in")}
          {tab("up", "Create account")}
        </div>
        <form
          id="auth-panel"
          role="tabpanel"
          aria-labelledby={`tab-${mode}`}
          onSubmit={submit}
          className="mt-5 space-y-4"
          noValidate
        >
          {mode === "in" ? (
            <div className="space-y-1.5">
              <Label htmlFor="login">Username or email</Label>
              <Input
                id="login"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={30}
                aria-describedby="username-hint"
                className="h-11"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <p id="username-hint" className="text-xs text-muted-foreground">
                3–30 characters: letters, numbers, - and _. No email needed.
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              className="h-11"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {mode === "up" && (
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Repeat password</Label>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                className="h-11"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                There's no email reset. If you forget it, ask the organizer who runs this site to
                reset it.
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-11 w-full text-base">
            {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
          </Button>
        </form>
      </div>
    </main>
  );
}
