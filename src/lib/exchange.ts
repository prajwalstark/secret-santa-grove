import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { solve } from "@/lib/draw";
import type { Tables } from "@/integrations/supabase/types";

export function personError(name: string, people: Pick<Tables<"participants">, "name">[]): string | null {
  if (people.length >= 80) return "An exchange can have at most 80 people.";
  if (!name.trim()) return "Enter a name.";
  if (people.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())) return "That name is already in this exchange.";
  return null;
}

export function canPick(giver: string, recipient: string, picks: Pick<Tables<"secret_picks">, "giver_id" | "recipient_id">[]): boolean {
  return giver !== recipient && !picks.some((p) => p.giver_id !== giver && p.recipient_id === recipient);
}

export function prepareDraw(people: Pick<Tables<"participants">, "id">[], pairs: Pick<Tables<"keep_apart">, "a_id" | "b_id">[], noSwap: boolean, picks: Pick<Tables<"secret_picks">, "giver_id" | "recipient_id">[]) {
  if (people.length < 3) throw new Error("Add at least 3 people to draw.");
  const matches = solve(people.map((p) => p.id), pairs.map((p): [string, string] => [p.a_id, p.b_id]), noSwap, Object.fromEntries(picks.map((p) => [p.giver_id, p.recipient_id])));
  if (!matches) throw new Error("No draw fits these rules. Remove a keep-apart pair or untick 'No two people draw each other'.");
  return Object.entries(matches).map(([giver, recipient]) => ({ giver, recipient }));
}

export async function loadExchange(id: string) {
  const [exchange, people, pairs, picks] = await Promise.all([
    supabase.from("exchanges").select("*").eq("id", id).single(),
    supabase.from("participants").select("*").eq("exchange_id", id).order("created_at"),
    supabase.from("keep_apart").select("*").eq("exchange_id", id),
    supabase.from("secret_picks").select("*").eq("exchange_id", id),
  ]);
  for (const result of [exchange, people, pairs, picks]) if (result.error) throw new Error(result.error.message);
  if (!exchange.data) throw new Error("Exchange not found.");
  return { exchange: exchange.data, people: people.data ?? [], pairs: pairs.data ?? [], picks: picks.data ?? [] };
}
export const exchangeQuery = (id: string) => queryOptions({ queryKey: ["exchange", id], queryFn: () => loadExchange(id) });
