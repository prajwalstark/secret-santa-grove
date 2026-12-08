import { describe, expect, it } from "vitest";
import {
  assertAdmin,
  displayName,
  isAdminEmail,
  isOrganizerEmail,
  isUsernameEmail,
  loginEmail,
  passwordError,
  usernameError,
  usernameToEmail,
} from "@/lib/username";

describe("usernames", () => {
  it("accepts 3-30 lowercase letters, digits, - and _ (case-insensitive)", () => {
    expect(usernameError("ana")).toBeNull();
    expect(usernameError("  Santa_Helper-2 ")).toBeNull();
    expect(usernameError("a".repeat(30))).toBeNull();
  });

  it("rejects too short, too long and other characters", () => {
    expect(usernameError("ab")).toMatch(/at least 3/);
    expect(usernameError("a".repeat(31))).toMatch(/30 characters or fewer/);
    expect(usernameError("ana smith")).toMatch(/letters, numbers/);
    expect(usernameError("ana@x.com")).toMatch(/letters, numbers/);
    expect(usernameError("ana.b")).toMatch(/letters, numbers/);
  });

  it("maps usernames to the internal .invalid address and back", () => {
    expect(usernameToEmail(" Ana_1 ")).toBe("ana_1@users.secret-santa.invalid");
    expect(displayName("ana_1@users.secret-santa.invalid")).toBe("ana_1");
    expect(displayName("Someone@Example.com")).toBe("someone@example.com");
  });

  it("treats sign-in input with @ as an email, otherwise as a username", () => {
    expect(loginEmail(" PrajwalStark777@Gmail.com ")).toBe("prajwalstark777@gmail.com");
    expect(loginEmail("Ana")).toBe("ana@users.secret-santa.invalid");
  });
});

describe("passwords", () => {
  it("requires 8 to 72 characters", () => {
    expect(passwordError("1234567")).toMatch(/at least 8/);
    expect(passwordError("12345678")).toBeNull();
    expect(passwordError("x".repeat(72))).toBeNull();
    expect(passwordError("x".repeat(73))).toMatch(/72/);
  });
});

describe("who may organize", () => {
  it("allows exactly the admin email and well-formed username addresses", () => {
    expect(isAdminEmail("PRAJWALSTARK777@gmail.com")).toBe(true);
    expect(isOrganizerEmail("prajwalstark777@gmail.com")).toBe(true);
    expect(isOrganizerEmail("ana@users.secret-santa.invalid")).toBe(true);
  });

  it("refuses look-alikes that a loose suffix match would let through", () => {
    expect(isOrganizerEmail("someone@gmail.com")).toBe(false);
    expect(isOrganizerEmail("prajwalstark777@gmail.com.evil.com")).toBe(false);
    expect(isUsernameEmail("ana@xusers.secret-santa.invalid")).toBe(false);
    expect(isUsernameEmail("ana@users.secret-santa.invalid.com")).toBe(false);
    expect(isUsernameEmail("ab@users.secret-santa.invalid")).toBe(false);
    expect(isUsernameEmail("a.b@users.secret-santa.invalid")).toBe(false);
    expect(isOrganizerEmail(null)).toBe(false);
  });

  it("assertAdmin passes only for the admin's verified email claim", () => {
    expect(() => assertAdmin({ email: "prajwalstark777@gmail.com" })).not.toThrow();
    expect(() => assertAdmin({ email: "ana@users.secret-santa.invalid" })).toThrow(
      /Only the admin/,
    );
    expect(() => assertAdmin({})).toThrow();
    expect(() => assertAdmin(null)).toThrow();
    expect(() => assertAdmin({ email: ["prajwalstark777@gmail.com"] })).toThrow();
  });
});
