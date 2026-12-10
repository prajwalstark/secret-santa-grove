// Server-only: uses the service-role client, which bypasses row-level security.
// Never import this from route or component files; load it inside server-function handlers.
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  displayName,
  isAdminEmail,
  isOrganizerEmail,
  isUsernameEmail,
  normalizeUsername,
  passwordError,
  usernameError,
  usernameToEmail,
} from "@/lib/username";

export const SIGNUP_LIMIT = 5;
export const SIGNUP_WINDOW_MS = 60 * 60 * 1000;

export type Result = { ok: true } | { ok: false; error: string };
export type Organizer = {
  id: string;
  username: string;
  isAdmin: boolean;
  createdAt: string;
  exchanges: number;
};

const UNAVAILABLE = "Sign-up isn't available right now. Please try again later.";

/** IPs are stored only as salted hashes, so the rate-limit table holds no raw addresses. */
export const hashIp = (ip: string) =>
  createHash("sha256").update(`secret-santa-signup:${ip}`).digest("hex");

/** Create a username organizer: validate, rate-limit per IP (failing closed), then create the account. */
export async function createOrganizer(
  input: { username: string; password: string },
  ip: string,
): Promise<Result> {
  const username = normalizeUsername(input.username);
  const problem = usernameError(username) ?? passwordError(input.password);
  if (problem) return { ok: false, error: problem };

  const ipHash = hashIp(ip || "unknown");
  const since = new Date(Date.now() - SIGNUP_WINDOW_MS).toISOString();
  const recent = await supabaseAdmin
    .from("signup_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", since);
  if (recent.error) {
    console.error("[signup] rate-limit check failed:", recent.error.message);
    return { ok: false, error: UNAVAILABLE };
  }
  if ((recent.count ?? 0) >= SIGNUP_LIMIT) {
    return {
      ok: false,
      error: "Too many accounts were created from this network. Try again in an hour.",
    };
  }
  const { error } = await supabaseAdmin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: input.password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error) {
    if (/already (been )?registered|already exists/i.test(error.message))
      return { ok: false, error: "That username is taken." };
    console.error("[signup] createUser failed:", error.message);
    // Show Supabase's short machine code (e.g. email_address_invalid) so a failure can be diagnosed
    // from the screen; the free-text message stays in the server log only.
    const code = (error as { code?: unknown }).code;
    const tag = typeof code === "string" && /^[a-z0-9_]{1,64}$/.test(code) ? ` (${code})` : "";
    return { ok: false, error: `Couldn't create the account${tag}. Please try again.` };
  }
  // Count only accounts that were actually created, so a failure on our side never locks
  // people out. If this log fails the account still exists; record it and carry on.
  const logged = await supabaseAdmin.from("signup_attempts").insert({ ip_hash: ipHash });
  if (logged.error)
    console.error(
      "[signup] rate-limit log failed after creating an account:",
      logged.error.message,
    );
  return { ok: true };
}

/** Every organizer account with its exchange count. Caller must already be verified as the admin. */
export async function listOrganizers(): Promise<Organizer[]> {
  const users: { id: string; email?: string; created_at: string }[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const { data: rows, error } = await supabaseAdmin.from("exchanges").select("owner_id");
  if (error) throw new Error(error.message);
  const counts = new Map<string, number>();
  for (const r of rows ?? []) counts.set(r.owner_id, (counts.get(r.owner_id) ?? 0) + 1);
  return users
    .filter((u) => isOrganizerEmail(u.email))
    .map((u) => ({
      id: u.id,
      username: displayName(u.email),
      isAdmin: isAdminEmail(u.email),
      createdAt: u.created_at,
      exchanges: counts.get(u.id) ?? 0,
    }))
    .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.username.localeCompare(b.username));
}

/** Set a new password for a username organizer. Caller must already be verified as the admin. */
export async function resetPassword(userId: string, password: string): Promise<Result> {
  const problem = passwordError(password);
  if (problem) return { ok: false, error: problem };
  const found = await supabaseAdmin.auth.admin.getUserById(userId);
  if (found.error || !found.data.user) return { ok: false, error: "Organizer not found." };
  if (!isUsernameEmail(found.data.user.email))
    return { ok: false, error: "Only username accounts can be reset here." };
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error) {
    console.error("[admin] password reset failed:", error.message);
    return { ok: false, error: "Couldn't reset the password. Please try again." };
  }
  return { ok: true };
}
