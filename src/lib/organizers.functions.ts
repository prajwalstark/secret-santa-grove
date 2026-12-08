// Server functions for organizer accounts. This file ships to the browser as RPC stubs, so all
// privileged code is loaded inside handlers from organizers.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/username";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const field = (d: unknown, key: string, max: number): string => {
  const v = d && typeof d === "object" ? (d as Record<string, unknown>)[key] : undefined;
  return typeof v === "string" ? v.slice(0, max) : "";
};

/** Best-effort client IP for rate limiting: the CDN's header first, then the proxy chain. */
function clientIp(): string {
  return (
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-real-ip") ??
    getRequestIP({ xForwardedFor: true }) ??
    ""
  );
}

export const createOrganizerAccount = createServerFn({ method: "POST" })
  .validator((d: unknown) => ({
    username: field(d, "username", 60),
    password: field(d, "password", 200),
  }))
  .handler(async ({ data }) => {
    const { createOrganizer } = await import("./organizers.server");
    return createOrganizer(data, clientIp());
  });

export const getOrganizers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertAdmin(context.claims);
    const { listOrganizers } = await import("./organizers.server");
    return listOrganizers();
  });

export const resetOrganizerPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => {
    const userId = field(d, "userId", 40);
    if (!UUID_RE.test(userId)) throw new Error("Invalid organizer.");
    return { userId, password: field(d, "password", 200) };
  })
  .handler(async ({ data, context }) => {
    assertAdmin(context.claims);
    const { resetPassword } = await import("./organizers.server");
    return resetPassword(data.userId, data.password);
  });
