import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake service-role client: records calls and returns canned results per step.
const state = {
  attemptsCount: 0 as number,
  countError: null as { message: string } | null,
  insertError: null as { message: string } | null,
  createError: null as { message: string } | null,
  targetEmail: "ana@users.secret-santa.invalid" as string | undefined,
  inserted: [] as unknown[],
  created: [] as unknown[],
  updated: [] as unknown[],
};

vi.mock("@/integrations/supabase/client.server", () => {
  const signupAttempts = {
    select: () => ({
      eq: () => ({
        gte: () => Promise.resolve({ count: state.attemptsCount, error: state.countError }),
      }),
    }),
    insert: (row: unknown) => {
      state.inserted.push(row);
      return Promise.resolve({ error: state.insertError });
    },
  };
  return {
    supabaseAdmin: {
      from: (table: string) => {
        if (table === "signup_attempts") return signupAttempts;
        return {
          select: () =>
            Promise.resolve({ data: [{ owner_id: "u1" }, { owner_id: "u1" }], error: null }),
        };
      },
      auth: {
        admin: {
          createUser: (args: unknown) => {
            state.created.push(args);
            return Promise.resolve({ error: state.createError });
          },
          getUserById: () =>
            Promise.resolve(
              state.targetEmail
                ? { data: { user: { email: state.targetEmail } }, error: null }
                : { data: { user: null }, error: { message: "not found" } },
            ),
          updateUserById: (id: string, attrs: unknown) => {
            state.updated.push({ id, attrs });
            return Promise.resolve({ error: null });
          },
          listUsers: () =>
            Promise.resolve({
              data: {
                users: [
                  {
                    id: "u2",
                    email: "zed@users.secret-santa.invalid",
                    created_at: "2026-12-09T00:00:00Z",
                  },
                  {
                    id: "u1",
                    email: "prajwalstark777@gmail.com",
                    created_at: "2026-12-07T00:00:00Z",
                  },
                  { id: "u3", email: "stranger@gmail.com", created_at: "2026-12-09T00:00:00Z" },
                ],
              },
              error: null,
            }),
        },
      },
    },
  };
});

const { createOrganizer, hashIp, listOrganizers, resetPassword, SIGNUP_LIMIT } =
  await import("@/lib/organizers.server");

beforeEach(() => {
  Object.assign(state, {
    attemptsCount: 0,
    countError: null,
    insertError: null,
    createError: null,
    targetEmail: "ana@users.secret-santa.invalid",
    inserted: [],
    created: [],
    updated: [],
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("createOrganizer", () => {
  it("creates a confirmed account on the internal address and logs a hashed IP", async () => {
    await expect(
      createOrganizer({ username: " Ana ", password: "longenough" }, "203.0.113.7"),
    ).resolves.toEqual({ ok: true });
    expect(state.created).toEqual([
      {
        email: "ana@users.secret-santa.invalid",
        password: "longenough",
        email_confirm: true,
        user_metadata: { username: "ana" },
      },
    ]);
    expect(state.inserted).toEqual([{ ip_hash: hashIp("203.0.113.7") }]);
    expect(JSON.stringify(state.inserted)).not.toContain("203.0.113.7");
  });

  it("validates before touching the database", async () => {
    await expect(
      createOrganizer({ username: "a b", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: expect.stringMatching(/letters, numbers/) });
    await expect(
      createOrganizer({ username: "ana", password: "short" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: expect.stringMatching(/at least 8/) });
    expect(state.inserted).toHaveLength(0);
    expect(state.created).toHaveLength(0);
  });

  it(`stops at ${SIGNUP_LIMIT} sign-ups per hour from one network`, async () => {
    state.attemptsCount = SIGNUP_LIMIT;
    await expect(
      createOrganizer({ username: "ana", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: expect.stringMatching(/Too many accounts/) });
    expect(state.created).toHaveLength(0);
  });

  it("fails closed when the rate-limit check fails", async () => {
    state.countError = { message: "relation does not exist" };
    await expect(
      createOrganizer({ username: "ana", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: expect.stringMatching(/isn't available/) });
    expect(state.created).toHaveLength(0);
  });

  it("counts only accounts that were created", async () => {
    state.createError = { message: "Database error saving new user" };
    await createOrganizer({ username: "ana", password: "longenough" }, "1.1.1.1");
    expect(state.inserted).toHaveLength(0);
    state.createError = null;
    await createOrganizer({ username: "ana", password: "longenough" }, "1.1.1.1");
    expect(state.inserted).toHaveLength(1);
  });

  it("keeps a created account even if logging it fails", async () => {
    state.insertError = { message: "permission denied" };
    await expect(
      createOrganizer({ username: "ana", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: true });
    expect(state.created).toHaveLength(1);
  });

  it("reports a taken username without leaking the internal error", async () => {
    state.createError = { message: "A user with this email address has already been registered" };
    await expect(
      createOrganizer({ username: "ana", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: "That username is taken." });
    state.createError = { message: "Database error saving new user" };
    await expect(
      createOrganizer({ username: "bob", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: "Couldn't create the account. Please try again." });
  });

  it("shows Supabase's short error code, but never its free-text message", async () => {
    state.createError = {
      message: 'Email address "x@y" is invalid',
      code: "email_address_invalid",
    } as { message: string };
    await expect(
      createOrganizer({ username: "cat", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({
      ok: false,
      error: "Couldn't create the account (email_address_invalid). Please try again.",
    });
    state.createError = { message: "boom", code: "Not A <code>" } as { message: string };
    await expect(
      createOrganizer({ username: "dan", password: "longenough" }, "1.1.1.1"),
    ).resolves.toEqual({ ok: false, error: "Couldn't create the account. Please try again." });
  });
});

describe("listOrganizers", () => {
  it("lists only organizer accounts, admin first, with exchange counts and no internal addresses", async () => {
    const list = await listOrganizers();
    expect(list.map((o) => [o.username, o.isAdmin, o.exchanges])).toEqual([
      ["prajwalstark777@gmail.com", true, 2],
      ["zed", false, 0],
    ]);
    expect(JSON.stringify(list)).not.toContain("secret-santa.invalid");
    expect(JSON.stringify(list)).not.toContain("stranger");
  });
});

describe("resetPassword", () => {
  it("resets a username account's password", async () => {
    await expect(
      resetPassword("11111111-1111-1111-1111-111111111111", "newpassword"),
    ).resolves.toEqual({ ok: true });
    expect(state.updated).toEqual([
      { id: "11111111-1111-1111-1111-111111111111", attrs: { password: "newpassword" } },
    ]);
  });

  it("refuses the admin's own email account, unknown users and weak passwords", async () => {
    state.targetEmail = "prajwalstark777@gmail.com";
    await expect(resetPassword("x", "newpassword")).resolves.toEqual({
      ok: false,
      error: expect.stringMatching(/Only username accounts/),
    });
    state.targetEmail = undefined;
    await expect(resetPassword("x", "newpassword")).resolves.toEqual({
      ok: false,
      error: "Organizer not found.",
    });
    await expect(resetPassword("x", "short")).resolves.toEqual({
      ok: false,
      error: expect.stringMatching(/at least 8/),
    });
    expect(state.updated).toHaveLength(0);
  });
});
