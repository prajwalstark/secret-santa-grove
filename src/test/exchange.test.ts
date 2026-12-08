import { describe, expect, it } from "vitest";
import { canPick, personError, prepareDraw } from "@/lib/exchange";

describe("exchange rules", () => {
  it("allows 80 people but not 81", () => {
    expect(personError("New", Array.from({ length: 79 }, (_, i) => ({ name: String(i) })))).toBeNull();
    expect(personError("New", Array.from({ length: 80 }, (_, i) => ({ name: String(i) })))).not.toBeNull();
  });
  it("names are unique within an exchange", () => {
    expect(personError(" ana ", [{ name: "Ana" }])).not.toBeNull();
    expect(personError("Ana", [])).toBeNull();
  });
  it("a secret pick cannot be the giver", () => {
    expect(canPick("a", "a", [])).toBe(false);
  });
  it("a secret recipient cannot be used twice", () => {
    expect(canPick("a", "c", [{ giver_id: "b", recipient_id: "c" }])).toBe(false);
    expect(canPick("b", "c", [{ giver_id: "b", recipient_id: "c" }])).toBe(true);
  });
  it("requires at least three people", () => {
    expect(() => prepareDraw([{ id: "a" }, { id: "b" }], [], false, [])).toThrow();
    expect(prepareDraw([{ id: "a" }, { id: "b" }, { id: "c" }], [], false, [])).toHaveLength(3);
  });
  it("passes keep-apart and fixed picks to the existing solver", () => {
    const draw = prepareDraw(["a", "b", "c", "d"].map((id) => ({ id })), [{ a_id: "a", b_id: "b" }], true, [{ giver_id: "a", recipient_id: "c" }]);
    expect(draw.find((p) => p.giver === "a")?.recipient).toBe("c");
    expect(draw.find((p) => p.giver === "b")?.recipient).not.toBe("a");
    expect(new Set(draw.map((p) => p.recipient)).size).toBe(4);
  });
  it("does not save an impossible draw", () => {
    expect(() => prepareDraw(["a", "b", "c"].map((id) => ({ id })), [{ a_id: "a", b_id: "b" }], true, [])).toThrow();
  });
});
