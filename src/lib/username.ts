/**
 * Who may organize, and how usernames map to sign-in emails.
 *
 * Username organizers get an internal address on the reserved `.invalid` top-level domain
 * (RFC 2606), so no email can ever be delivered to it. The database enforces the same pattern
 * in only_organizer_signup() and is_organizer(); keep the two in step.
 */
export const ADMIN_EMAIL = "prajwalstark777@gmail.com";
export const USERNAME_DOMAIN = "users.secret-santa.invalid";

const USERNAME_RE = /^[a-z0-9_-]{3,30}$/;
const USERNAME_EMAIL_RE = /^[a-z0-9_-]{3,30}@users\.secret-santa\.invalid$/;

const norm = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

export const normalizeUsername = (raw: string) => raw.trim().toLowerCase();

/** A user-facing problem with a username, or null when it is usable. */
export function usernameError(raw: string): string | null {
  const u = normalizeUsername(raw);
  if (u.length < 3) return "Use at least 3 characters.";
  if (u.length > 30) return "Use 30 characters or fewer.";
  if (!USERNAME_RE.test(u)) return "Use only letters, numbers, - and _.";
  return null;
}

/** A user-facing problem with a password, or null. 72 is the bcrypt input limit Supabase uses. */
export function passwordError(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (pw.length > 72) return "Use 72 characters or fewer.";
  return null;
}

export const isAdminEmail = (email: string | null | undefined) => norm(email) === ADMIN_EMAIL;
export const isUsernameEmail = (email: string | null | undefined) =>
  USERNAME_EMAIL_RE.test(norm(email));
export const isOrganizerEmail = (email: string | null | undefined) =>
  isAdminEmail(email) || isUsernameEmail(email);

export const usernameToEmail = (username: string) =>
  `${normalizeUsername(username)}@${USERNAME_DOMAIN}`;

/** The sign-in field takes a username or an email; anything with "@" is treated as an email. */
export function loginEmail(input: string): string {
  const v = input.trim();
  return v.includes("@") ? v.toLowerCase() : usernameToEmail(v);
}

/** What to show for an account: the username, never the internal address. */
export function displayName(email: string | null | undefined): string {
  const e = norm(email);
  return isUsernameEmail(e) ? e.slice(0, e.indexOf("@")) : e;
}

/** Throws unless verified JWT claims belong to the admin. Used by admin-only server functions. */
export function assertAdmin(claims: unknown): void {
  const email =
    claims && typeof claims === "object" ? (claims as { email?: unknown }).email : undefined;
  if (typeof email !== "string" || !isAdminEmail(email))
    throw new Error("Only the admin can do this.");
}
