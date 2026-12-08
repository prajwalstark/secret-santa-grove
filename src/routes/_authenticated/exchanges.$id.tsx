import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ArrowLeft, CheckCircle2, Circle, Copy, Eye, EyeOff, Gift, Lock, Plus, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { exchangeQuery, loadExchange, loadMatches, clearDraw, openedCount, redrawWarning, resetWarning, personError, canPick, prepareDraw } from "@/lib/exchange";
import { buildMessage } from "@/lib/message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { ChristmasTree } from "@/components/ChristmasTree";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ThemeToggle } from "@/components/ThemeToggle";

export const Route = createFileRoute("/_authenticated/exchanges/$id")({
  loader: ({ params, context }) => context.queryClient.ensureQueryData(exchangeQuery(params.id)),
  head: () => ({ meta: [
    { title: "Manage exchange — Secret Santa Draw" },
    { name: "description", content: "Manage your private Secret Santa people, draw rules and invitation links." },
    { property: "og:title", content: "Manage exchange — Secret Santa Draw" },
    { property: "og:description", content: "Manage your private Secret Santa exchange." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  pendingComponent: () => <p className="p-6" role="status">Loading exchange…</p>,
  component: ExchangePage,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-4 border-t border-border py-6"><h2 className="text-2xl font-semibold">{title}</h2>{children}</section>;
}
function ExchangePage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(exchangeQuery(id));
  return <ExchangeEditor key={id} data={data} />;
}
function ExchangeEditor({ data }: { data: Awaited<ReturnType<typeof loadExchange>> }) {
  const { exchange, people, pairs, picks } = data;
  const id = exchange.id;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(exchange.name);
  const [budget, setBudget] = useState(exchange.budget);
  const [date, setDate] = useState(exchange.exchange_date ?? "");
  const [note, setNote] = useState(exchange.note);
  const [noSwap, setNoSwap] = useState(exchange.no_swap);
  const [person, setPerson] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState("");
  const [showAll, setShowAll] = useState(false);
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  // A saved draw locks people and rules so every secret link keeps pointing at a consistent set of matches.
  const drawn = Boolean(exchange.drawn_at);
  const opened = openedCount(people);
  const matches = useQuery({
    queryKey: ["matches", id, exchange.drawn_at],
    queryFn: () => loadMatches(id),
    enabled: drawn && showAll,
    gcTime: 0,
  });
  async function run(action: () => Promise<void>, success = "") {
    setBusy(true); setError(""); setStatus("");
    try { await action(); await qc.invalidateQueries({ queryKey: ["exchange", id] }); await qc.invalidateQueries({ queryKey: ["exchanges"] }); setStatus(success); }
    catch (err) { setError(err instanceof Error ? err.message : (err as { message?: string })?.message ?? "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }
  async function saveDetails() {
    if (!name.trim()) throw new Error("Enter an exchange name.");
    const { error } = await supabase.from("exchanges").update({ name: name.trim(), budget: budget.trim(), exchange_date: date || null, note: note.trim(), no_swap: noSwap }).eq("id", id).select("id").single();
    if (error) throw error;
  }
  async function copy(p: typeof people[number], message: boolean) {
    try {
      const link = `${window.location.origin}/reveal/${p.token}`;
      await navigator.clipboard.writeText(message ? buildMessage({ name: p.name, exchange: exchange.name, link, budget: exchange.budget, date: exchange.exchange_date }) : link);
      const key = `${p.id}-${message}`; setCopied(key);
      window.setTimeout(() => setCopied((current) => current === key ? "" : current), 2000);
    } catch { setError("Couldn't copy. Please allow clipboard access and try again."); }
  }
  function doDraw() {
    void run(async () => {
      await saveDetails(); const fresh = await loadExchange(id);
      const draw = prepareDraw(fresh.people, fresh.pairs, fresh.exchange.no_swap, fresh.picks);
      const { error } = await supabase.rpc("save_draw", { _exchange_id: id, _pairs: draw }); if (error) throw error;
      setShowAll(false);
    }, drawn ? "Names redrawn. Links stay the same." : "Names drawn. Your secret links are ready.");
  }
  function menu(label: string, value: string, onChange: (value: string) => void, options: typeof people, random = false) {
    return <Select value={value} onValueChange={onChange} disabled={busy || drawn}>
      <SelectTrigger aria-label={label} className="h-11 min-w-0 bg-background"><SelectValue placeholder="Choose a person" /></SelectTrigger>
      <SelectContent>{random && <SelectItem value="random" className="min-h-11">Random</SelectItem>}{options.map((p) => <SelectItem key={p.id} value={p.id} className="min-h-11">{p.name}</SelectItem>)}</SelectContent>
    </Select>;
  }
  return <div className="min-h-screen lg:grid lg:grid-cols-[360px_1fr]">
    <aside className="bg-scene h-[360px] lg:sticky lg:top-0 lg:h-screen"><ChristmasTree tags={people.map((p) => p.name)} className="h-full" /></aside>
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-5 sm:px-8">
      <header className="flex items-center justify-between gap-2"><Button asChild variant="ghost" className="min-h-11"><Link to="/dashboard"><ArrowLeft />Your exchanges</Link></Button><ThemeToggle /></header>
      <h1 className="mt-5 break-words text-3xl font-semibold">{exchange.name}</h1>
      <div className="sticky top-0 z-10 bg-background py-3" aria-live="polite">{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{status && <p role="status" className="text-sm text-success">{status}</p>}</div>
      <Section title="Exchange details">
        <form onSubmit={(e) => { e.preventDefault(); void run(saveDetails, "Exchange saved."); }} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="exchange-name">Exchange name</Label><Input id="exchange-name" required value={name} onChange={(e) => setName(e.target.value)} className="h-11" /></div>
          <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="budget">Budget</Label><Input id="budget" value={budget} onChange={(e) => setBudget(e.target.value)} className="h-11" /></div><div className="space-y-2"><Label htmlFor="exchange-date">Exchange date</Label><Input id="exchange-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-11" /></div></div>
          <div className="space-y-2"><Label htmlFor="note">Note</Label><Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <Label htmlFor="no-swap" className="flex min-h-11 cursor-pointer items-center gap-3"><Checkbox id="no-swap" checked={noSwap} disabled={drawn} onCheckedChange={(v) => setNoSwap(v === true)} className="size-6" />No two people draw each other</Label>
          <div className="flex flex-wrap gap-2"><Button disabled={busy} type="submit" className="min-h-11">Save details</Button><ConfirmButton disabled={busy} title="Delete this exchange?" description="All people, rules and secret links for this exchange will be deleted. This cannot be undone." confirmLabel="Delete exchange" variant="destructive" onConfirm={() => { void run(async () => { const { error } = await supabase.from("exchanges").delete().eq("id", id).select("id").single(); if (error) throw error; await navigate({ to: "/dashboard", replace: true }); }); }}><Trash2 />Delete exchange</ConfirmButton></div>
        </form>
      </Section>
      <Section title={`People · ${people.length}/80`}>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => {
          const fresh = await loadExchange(id); const problem = personError(person, fresh.people); if (problem) throw new Error(problem);
          const { error } = await supabase.from("participants").insert({ exchange_id: id, name: person.trim() }); if (error) throw error; setPerson("");
        }); }}><div className="min-w-0 grow space-y-2"><Label htmlFor="person-name">Name</Label><Input id="person-name" maxLength={60} required value={person} onChange={(e) => setPerson(e.target.value)} className="h-11" /></div><Button className="min-h-11" disabled={busy || drawn || people.length >= 80}><Plus />Add</Button></form>
        <ul className="grid gap-2 sm:grid-cols-2">{people.map((p) => <li key={p.id} className="flex min-w-0 items-center justify-between gap-2"><span className="tag-paper tag-hole relative min-w-0 break-words py-2 pl-7 pr-3 font-hand text-2xl">{p.name}</span><Button title={`Remove ${p.name}`} aria-label={`Remove ${p.name}`} size="icon" variant="ghost" className="size-11 shrink-0" disabled={busy || drawn} onClick={() => { void run(async () => { const { error } = await supabase.from("participants").delete().eq("id", p.id); if (error) throw error; setA(""); setB(""); }); }}><Trash2 /></Button></li>)}</ul>
      </Section>
      <Section title="Keep apart">
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); void run(async () => {
          if (!a || !b || a === b) throw new Error("Choose two different people.");
          if (pairs.some((p) => (p.a_id === a && p.b_id === b) || (p.a_id === b && p.b_id === a))) throw new Error("That pair is already kept apart.");
          const [first, second] = [a, b].sort(); if (!first || !second) return;
          const { error } = await supabase.from("keep_apart").insert({ exchange_id: id, a_id: first, b_id: second }); if (error) throw error; setA(""); setB("");
        }); }}><div className="space-y-2"><Label>First person</Label>{menu("First person", a, setA, people.filter((p) => p.id !== b))}</div><div className="space-y-2"><Label>Second person</Label>{menu("Second person", b, setB, people.filter((p) => p.id !== a))}</div><Button disabled={busy || drawn || people.length < 2} className="min-h-11 self-end"><Plus />Add pair</Button></form>
        <ul>{pairs.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 border-b border-border py-2"><span className="min-w-0 break-words">{names[p.a_id]} &amp; {names[p.b_id]}</span><Button disabled={busy || drawn} aria-label={`Remove pair ${names[p.a_id]} and ${names[p.b_id]}`} title="Remove pair" variant="ghost" size="icon" className="size-11 shrink-0" onClick={() => { void run(async () => { const { error } = await supabase.from("keep_apart").delete().eq("id", p.id); if (error) throw error; }); }}><Trash2 /></Button></li>)}</ul>
      </Section>
      <Section title="Secret picks">
        <div className="space-y-3">{people.map((p) => <div key={p.id} className="grid min-w-0 items-center gap-2 sm:grid-cols-2"><Label className="break-words">{p.name} draws</Label>{menu(`${p.name} draws`, picks.find((pick) => pick.giver_id === p.id)?.recipient_id ?? "random", (recipient) => { void run(async () => {
          if (recipient === "random") { const { error } = await supabase.from("secret_picks").delete().eq("giver_id", p.id).eq("exchange_id", id); if (error) throw error; }
          else { const fresh = await loadExchange(id); if (!canPick(p.id, recipient, fresh.picks)) throw new Error("Choose a different recipient. Each person can be picked only once."); const { error } = await supabase.from("secret_picks").upsert({ exchange_id: id, giver_id: p.id, recipient_id: recipient }, { onConflict: "giver_id" }); if (error) throw error; }
        }); }, people.filter((r) => canPick(p.id, r.id, picks)), true)}</div>)}</div>
      </Section>
      <Section title="Draw names">
        {!drawn ? <Button disabled={busy} className="min-h-11" onClick={doDraw}><Gift />{busy ? "Please wait…" : "Draw names"}</Button> : <div className="space-y-4">
          <p className="flex items-start gap-2"><Lock aria-hidden className="mt-1 size-4 shrink-0" />Names are drawn. People, keep-apart pairs, secret picks and the no-swap rule are locked so everyone's link stays consistent. {opened} of {people.length} opened their link.</p>
          <div className="flex flex-wrap gap-2">
            <ConfirmButton disabled={busy} title="Redraw names?" description={redrawWarning(opened)} confirmLabel="Redraw" variant="default" onConfirm={doDraw}><Shuffle />Redraw</ConfirmButton>
            <ConfirmButton disabled={busy} title="Reset the draw?" description={resetWarning(opened)} confirmLabel="Reset draw" onConfirm={() => { void run(async () => { await clearDraw(id); setShowAll(false); }, "Draw reset. You can edit people and rules again."); }}><RotateCcw />Reset draw to edit</ConfirmButton>
          </div>
          {!showAll ? <ConfirmButton disabled={busy} title="Show every match?" description="Anyone who can see your screen will see who is buying for whom." confirmLabel="Reveal all" onConfirm={() => setShowAll(true)}><Eye />Reveal all matches</ConfirmButton> : <div className="space-y-3 rounded-xl border border-border p-4">
            {matches.isPending ? <p role="status">Loading matches…</p> : matches.error ? <p role="alert" className="text-sm text-destructive">{matches.error.message}</p> : <ul className="space-y-1">{matches.data?.map((m) => <li key={m.giver_id} className="break-words"><span className="font-medium">{names[m.giver_id]}</span> buys for <span className="font-medium">{names[m.recipient_id]}</span></li>)}</ul>}
            <Button variant="outline" className="min-h-11" onClick={() => setShowAll(false)}><EyeOff />Hide matches</Button>
          </div>}
        </div>}
      </Section>
      <Section title="Send links">
        <ul className="divide-y divide-border">{people.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0 break-words font-medium">{p.name}<span className="mt-0.5 flex items-center gap-1 text-sm font-normal text-muted-foreground">{p.first_opened_at ? <><CheckCircle2 aria-hidden className="size-4 text-success" />Opened</> : <><Circle aria-hidden className="size-4" />Not opened yet</>}</span></span><div className="flex flex-wrap gap-2"><Button variant="outline" className="min-h-11" onClick={() => { void copy(p, false); }}><Copy />{copied === `${p.id}-false` ? "Copied" : "Copy link"}</Button><Button variant="outline" className="min-h-11" onClick={() => { void copy(p, true); }}><Copy />{copied === `${p.id}-true` ? "Copied" : "Copy message"}</Button></div></li>)}</ul>
        <span className="sr-only" role="status">{copied ? "Copied" : ""}</span>
      </Section>
    </main>
  </div>;
}
