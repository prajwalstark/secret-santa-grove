import { describe, expect, it } from "vitest";
import { drawNames, solve } from "@/lib/draw";
import { buildMessage } from "@/lib/message";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

function valid(m: Record<string, string>, names: string[]) {
  expect(Object.keys(m).sort()).toEqual([...names].sort());
  expect(new Set(Object.values(m)).size).toBe(names.length);
  for (const [g, r] of Object.entries(m)) expect(g).not.toBe(r);
}

describe("draw", () => {
  it("everyone gives and receives exactly one, never themselves", () => {
    for (let k = 0; k < 200; k++) {
      const n = ids(3 + (k % 20));
      const m = solve(n, [], true);
      expect(m).not.toBeNull();
      valid(m!, n);
    }
  });
  it("respects keep-apart pairs", () => {
    const n = ids(6);
    for (let k = 0; k < 200; k++) {
      const m = solve(n, [["p0", "p1"], ["p2", "p3"]], true)!;
      valid(m, n);
      expect(m["p0"]).not.toBe("p1");
      expect(m["p1"]).not.toBe("p0");
      expect(m["p2"]).not.toBe("p3");
    }
  });
  it("no-swap forbids A->B and B->A", () => {
    const n = ids(5);
    for (let k = 0; k < 200; k++) {
      const m = solve(n, [], true)!;
      for (const [g, r] of Object.entries(m)) expect(m[r]).not.toBe(g);
    }
  });
  it("secret picks are kept and exempt from keep-apart", () => {
    const n = ids(5);
    for (let k = 0; k < 100; k++) {
      const m = solve(n, [["p0", "p1"]], true, { p0: "p1" })!;
      valid(m, n);
      expect(m["p0"]).toBe("p1");
      expect(m["p1"]).not.toBe("p0");
    }
  });
  it("swap allowed only when both halves are secret picks", () => {
    const m = solve(ids(5), [], true, { p0: "p1", p1: "p0" })!;
    expect(m["p0"]).toBe("p1");
    expect(m["p1"]).toBe("p0");
  });
  it("three people with no-swap is impossible only when pairs block it", () => {
    expect(solve(ids(3), [["p0", "p1"]], true)).toBeNull();
    const r = drawNames(ids(3), [["p0", "p1"]], true, {});
    expect(r.ok).toBe(false);
  });
  it("needs at least 3 people", () => {
    expect(drawNames(ids(2), [], false, {}).ok).toBe(false);
  });
});

describe("message", () => {
  it("includes all fields", () => {
    expect(
      buildMessage({ name: "Ana", exchange: "Office", link: "https://x/r/1", budget: "$25", date: "2026-12-24" }),
    ).toBe("Hi Ana! Open your Secret Santa match for Office: https://x/r/1. Budget: $25. Exchange: December 24, 2026. Keep it secret!");
  });
  it("leaves out empty fields", () => {
    expect(buildMessage({ name: "Ana", exchange: "Office", link: "L", budget: "", date: null })).toBe(
      "Hi Ana! Open your Secret Santa match for Office: L. Keep it secret!",
    );
  });
});
