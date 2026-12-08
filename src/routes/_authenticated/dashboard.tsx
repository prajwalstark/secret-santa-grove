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

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Secret Santa Draw" }, { name: "description", content: "Create and manage your private Secret Santa exchanges." }, { property: "og:title", content: "Dashboard — Secret Santa Draw" }, { property: "og:description", content: "Create and manage your private Secret Santa exchanges." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Dashboard,
});

function Dashboard() {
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
          <h1 className="text-3xl font-semibold">Your exchanges</h1>
          <div className="flex gap-2"><ThemeToggle /><Button variant="outline" className="min-h-11" onClick={signOut}>Sign out</Button></div>
        </header>
        <form onSubmit={create} className="mt-6 flex items-end gap-2">
          <div className="grow space-y-1.5"><Label htmlFor="xname">New exchange name</Label>
            <Input id="xname" className="h-11" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <Button type="submit" disabled={busy} className="h-11">Create</Button>
        </form>
        {(error || loadError) && <p role="alert" className="mt-3 text-sm text-destructive">{error || loadError?.message}</p>}
        <ul className="mt-6 space-y-2">
          {data.map((x) => (<li key={x.id}><Button asChild variant="outline" className="h-auto min-h-14 w-full justify-start whitespace-normal text-left"><Link to="/exchanges/$id" params={{ id: x.id }}><span className="break-words">{x.name}</span></Link></Button></li>))}
        </ul>
      </main>
    </div>
  );
}
