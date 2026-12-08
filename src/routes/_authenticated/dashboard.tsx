import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChristmasTree } from "@/components/ChristmasTree";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSignOut } from "@/lib/useSignOut";
import { displayName, isAdminEmail, passwordError } from "@/lib/username";
import { getOrganizers, resetOrganizerPassword } from "@/lib/organizers.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Secret Santa Draw" }, { name: "description", content: "Create and manage your private Secret Santa exchanges." }, { property: "og:title", content: "Dashboard — Secret Santa Draw" }, { property: "og:description", content: "Create and manage your private Secret Santa exchanges." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { user } = Route.useRouteContext();
  const isAdmin = isAdminEmail(user.email);
  const qc = useQueryClient();
  const signOut = useSignOut();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { data = [], error: loadError } = useQuery({
    queryKey: ["exchanges"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exchanges").select("*").order("created_at");
      if (error) throw error;
      return data;
    },
  });
  // Admin only: the server re-checks the caller's verified email before returning anything.
  const organizers = useQuery({ queryKey: ["organizers"], queryFn: () => getOrganizers(), enabled: isAdmin });
  const ownerName = new Map((organizers.data ?? []).map((o) => [o.id, o.username]));
  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setError("");
    const { error } = await supabase.from("exchanges").insert({ name: name.trim() });
    if (error) setError(error.message);
    else { setName(""); await qc.invalidateQueries({ queryKey: ["exchanges"] }); }
    setBusy(false);
  }
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[420px_1fr]">
      <aside className="bg-scene h-72 lg:sticky lg:top-0 lg:h-screen">
        <ChristmasTree tags={data.map((x) => x.name)} className="h-full" />
      </aside>
      <main className="mx-auto w-full max-w-2xl p-5">
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0"><h1 className="text-3xl font-semibold">{isAdmin ? "All exchanges" : "Your exchanges"}</h1><p className="break-words text-sm text-muted-foreground">Signed in as {displayName(user.email)}{isAdmin ? " (admin)" : ""}</p></div>
          <div className="flex gap-2"><ThemeToggle /><Button variant="outline" className="min-h-11" onClick={signOut}>Sign out</Button></div>
        </header>
        <form onSubmit={create} className="mt-6 flex items-end gap-2">
          <div className="grow space-y-1.5"><Label htmlFor="xname">New exchange name</Label>
            <Input id="xname" className="h-11" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <Button type="submit" disabled={busy} className="h-11">Create</Button>
        </form>
        {(error || loadError) && <p role="alert" className="mt-3 text-sm text-destructive">{error || loadError?.message}</p>}
        <ul className="mt-6 space-y-2">
          {data.map((x) => (<li key={x.id}><Button asChild variant="outline" className="h-auto min-h-14 w-full justify-start whitespace-normal text-left"><Link to="/exchanges/$id" params={{ id: x.id }}><span className="min-w-0 break-words">{x.name}{isAdmin && x.owner_id !== user.id && <span className="block text-sm font-normal text-muted-foreground">by {ownerName.get(x.owner_id) ?? "another organizer"}</span>}</span></Link></Button></li>))}
        </ul>
        {isAdmin && <OrganizersPanel query={organizers} />}
      </main>
    </div>
  );
}

type OrganizersQuery = ReturnType<typeof useQuery<Awaited<ReturnType<typeof getOrganizers>>>>;

function OrganizersPanel({ query }: { query: OrganizersQuery }) {
  const [resetId, setResetId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function reset(e: React.FormEvent, id: string, username: string) {
    e.preventDefault();
    const problem = passwordError(password);
    if (problem) return setMsg({ ok: false, text: problem });
    setBusy(true); setMsg(null);
    try {
      const result = await resetOrganizerPassword({ data: { userId: id, password } });
      if (!result.ok) throw new Error(result.error);
      setMsg({ ok: true, text: `Password for ${username} reset. Tell them the new one privately.` });
      setResetId(null); setPassword("");
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Couldn't reset the password." });
    } finally { setBusy(false); }
  }
  return (
    <section className="mt-10 border-t border-border pt-6" aria-labelledby="organizers-heading">
      <h2 id="organizers-heading" className="text-2xl font-semibold">Organizers</h2>
      <p className="mt-1 text-sm text-muted-foreground">Only you can see this list. Username accounts have no email, so you reset their passwords here.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-success" : "text-destructive"}`}>{msg.text}</p>}
      {query.isPending ? <p role="status" className="mt-4">Loading organizers…</p> : query.error ? <p role="alert" className="mt-4 text-sm text-destructive">{query.error.message}</p> : (
        <ul className="mt-4 divide-y divide-border">
          {query.data?.map((o) => (
            <li key={o.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-medium">{o.username}{o.isAdmin ? " (you)" : ""}</p>
                  <p className="text-sm text-muted-foreground">Joined {new Date(o.createdAt).toLocaleDateString()} · {o.exchanges} {o.exchanges === 1 ? "exchange" : "exchanges"}</p>
                </div>
                {!o.isAdmin && resetId !== o.id && <Button variant="outline" className="min-h-11" onClick={() => { setResetId(o.id); setPassword(""); setMsg(null); }}>Reset password</Button>}
              </div>
              {resetId === o.id && (
                <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { void reset(e, o.id, o.username); }}>
                  <div className="min-w-0 grow space-y-1.5"><Label htmlFor={`pw-${o.id}`}>New password for {o.username}</Label>
                    <Input id={`pw-${o.id}`} type="password" autoComplete="new-password" className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
                  <Button type="submit" disabled={busy} className="min-h-11">{busy ? "Saving…" : "Save"}</Button>
                  <Button type="button" variant="ghost" className="min-h-11" onClick={() => { setResetId(null); setPassword(""); }}>Cancel</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
