const SEP = "\u0000";

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const ai = a[i] as T;
    a[i] = a[j] as T;
    a[j] = ai;
  }
  return a;
}

// names: participant ids; pairs: [idA, idB][]; fixed: { giverId: recipientId }
// returns { giverId: recipientId } or null if impossible
export function solve(
  names: string[],
  pairs: [string, string][],
  noSwap: boolean,
  fixed: Record<string, string> = {},
): Record<string, string> | null {
  if (names.length < 2) return null;
  const used0 = new Set<string>();
  for (const [g, r] of Object.entries(fixed)) {
    if (!names.includes(g) || !names.includes(r) || g === r || used0.has(r)) return null;
    used0.add(r);
  }
  const bl = new Set<string>();
  pairs.forEach(([a, b]) => {
    bl.add(a + SEP + b);
    bl.add(b + SEP + a);
  });
  const free = names.filter((g) => !(g in fixed));
  const deg = (g: string) => names.reduce((k, r) => k + (bl.has(g + SEP + r) ? 1 : 0), 0);
  for (let attempt = 0; attempt < 100; attempt++) {
    const order = shuffle(free.slice()).sort((a, b) => deg(b) - deg(a));
    const res: Record<string, string> = { ...fixed };
    const used = new Set(Object.values(fixed));
    let steps = 0,
      capped = false;
    const bt = (i: number): boolean => {
      if (i === order.length) return true;
      if (++steps > 50000) {
        capped = true;
        return false;
      }
      const g = order[i] as string;
      const c = shuffle(
        names.filter(
          (r) => r !== g && !used.has(r) && !bl.has(g + SEP + r) && !(noSwap && res[r] === g),
        ),
      );
      for (const r of c) {
        res[g] = r;
        used.add(r);
        if (bt(i + 1)) return true;
        if (capped) return false;
        used.delete(r);
        delete res[g];
      }
      return false;
    };
    if (bt(0)) return res;
    if (!capped) return null;
  }
  return null;
}

export type DrawResult =
  | { ok: true; matches: Record<string, string> }
  | { ok: false; error: string };

export const IMPOSSIBLE_MESSAGE =
  "No valid draw exists with these rules. Remove a keep-apart pair or untick “No two people draw each other”.";

export function drawNames(
  ids: string[],
  pairs: [string, string][],
  noSwap: boolean,
  fixed: Record<string, string>,
): DrawResult {
  if (ids.length < 3) return { ok: false, error: "You need at least 3 people to draw names." };
  const matches = solve(ids, pairs, noSwap, fixed);
  if (!matches) return { ok: false, error: IMPOSSIBLE_MESSAGE };
  return { ok: true, matches };
}
