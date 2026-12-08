import { beforeEach, describe, expect, it, vi } from "vitest";

// Record every query the helpers build, so the tests can assert exactly what reaches the database.
const calls: { table: string; op: string; args: unknown[] }[] = [];
const results: Record<string, { data?: unknown; error: { message: string } | null }> = {};

function builder(table: string) {
  const chain = {
    delete: (...args: unknown[]) => {
      calls.push({ table, op: "delete", args });
      return chain;
    },
    update: (...args: unknown[]) => {
      calls.push({ table, op: "update", args });
      return chain;
    },
    select: (...args: unknown[]) => {
      calls.push({ table, op: "select", args });
      return chain;
    },
    eq: (...args: unknown[]) => {
      calls.push({ table, op: "eq", args });
      return chain;
    },
    single: () => Promise.resolve(results[`${table}:single`] ?? { data: {}, error: null }),
    then: (resolve: (v: unknown) => void) => resolve(results[table] ?? { data: [], error: null }),
  };
  return chain;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (t: string) => builder(t) },
}));

const { clearDraw, loadMatches, openedCount, redrawWarning, resetWarning } =
  await import("@/lib/exchange");

beforeEach(() => {
  calls.length = 0;
  for (const k of Object.keys(results)) delete results[k];
});

describe("opened count and confirmation text", () => {
  it("counts only people who opened their link", () => {
    expect(
      openedCount([
        { first_opened_at: null },
        { first_opened_at: "2026-12-09T10:00:00Z" },
        { first_opened_at: null },
      ]),
    ).toBe(1);
    expect(openedCount([])).toBe(0);
  });

  it("redraw warning names how many already saw a match, with correct grammar", () => {
    expect(redrawWarning(0)).toMatch(/^Nobody has opened/);
    expect(redrawWarning(1)).toMatch(/^1 person has already opened/);
    expect(redrawWarning(3)).toMatch(/^3 people have already opened/);
    expect(redrawWarning(3)).toMatch(/Links stay the same\.$/);
  });

  it("reset warning mentions earlier viewers only when there are some", () => {
    expect(resetWarning(0)).not.toMatch(/already seen/);
    expect(resetWarning(1)).toMatch(/1 person has already seen their match/);
    expect(resetWarning(2)).toMatch(/2 people have already seen their match/);
  });
});

describe("clearDraw", () => {
  it("deletes this exchange's matches, then clears drawn_at on the same exchange", async () => {
    await clearDraw("ex-1");
    expect(calls).toEqual([
      { table: "assignments", op: "delete", args: [] },
      { table: "assignments", op: "eq", args: ["exchange_id", "ex-1"] },
      { table: "exchanges", op: "update", args: [{ drawn_at: null }] },
      { table: "exchanges", op: "eq", args: ["id", "ex-1"] },
      { table: "exchanges", op: "select", args: ["id"] },
    ]);
  });

  it("stops before touching the exchange if deleting matches fails", async () => {
    results["assignments"] = { error: { message: "permission denied" } };
    await expect(clearDraw("ex-1")).rejects.toThrow("permission denied");
    expect(calls.some((c) => c.table === "exchanges")).toBe(false);
  });

  it("reports a failure to clear drawn_at", async () => {
    results["exchanges:single"] = { error: { message: "no rows" } };
    await expect(clearDraw("ex-1")).rejects.toThrow("no rows");
  });
});

describe("loadMatches", () => {
  it("reads only giver and recipient for one exchange", async () => {
    results["assignments"] = { data: [{ giver_id: "a", recipient_id: "b" }], error: null };
    await expect(loadMatches("ex-9")).resolves.toEqual([{ giver_id: "a", recipient_id: "b" }]);
    expect(calls).toEqual([
      { table: "assignments", op: "select", args: ["giver_id, recipient_id"] },
      { table: "assignments", op: "eq", args: ["exchange_id", "ex-9"] },
    ]);
  });
});
