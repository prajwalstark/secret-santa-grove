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

/** How many participants have opened their secret link at least once. */
export function openedCount(people: Pick<Tables<"participants">, "first_opened_at">[]): number {
  return people.filter((p) => p.first_opened_at).length;
}

/** Confirmation text for a redraw, so the organizer knows who has already seen a match. */
export function redrawWarning(opened: number): string {
  if (opened === 0) return "Nobody has opened their link yet. Everyone gets a new match, and their links stay the same.";
  const who = opened === 1 ? "1 person has" : `${opened} people have`;
  return `${who} already opened their link and seen a match. After a redraw they'll see a different match the next time they open it. Links stay the same.`;
}

/** Confirmation text for resetting a draw so people and rules can be edited again. */
export function resetWarning(opened: number): string {
  const seen = opened === 0 ? "" : opened === 1 ? " 1 person has already seen their match." : ` ${opened} people have already seen their match.`;
  return `This deletes the current matches so you can edit people and rules.${seen} Links stay the same and show "not drawn yet" until you draw again.`;
}

/** Remove the current draw: matches first, then the drawn marker that locks editing. */
export async function clearDraw(exchangeId: string): Promise<void> {
  const removed = await supabase.from("assignments").delete().eq("exchange_id", exchangeId);
  if (removed.error) throw new Error(removed.error.message);
  const updated = await supabase.from("exchanges").update({ drawn_at: null }).eq("id", exchangeId).select("id").single();
  if (updated.error) throw new Error(updated.error.message);
}

/** Every giver -> recipient pair; loaded only when the organizer chooses "Reveal all matches". */
export async function loadMatches(exchangeId: string) {
  const { data, error } = await supabase.from("assignments").select("giver_id, recipient_id").eq("exchange_id", exchangeId);
  if (error) throw new Error(error.message);
  return data ?? [];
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
