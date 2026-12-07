import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { isOrganizerEmail } from "@/lib/organizer";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    const u = data.user;
    if (!u) throw redirect({ to: "/auth" });
    if (!isOrganizerEmail(u.email) || !u.email_confirmed_at) {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth" });
    }
    return { user: u };
  },
  component: () => <Outlet />,
});
