import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Gift, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatExchangeDate } from "@/lib/message";
import { Button } from "@/components/ui/button";
import { ChristmasTree } from "@/components/ChristmasTree";

export const Route = createFileRoute("/reveal/$token")({
  head: () => ({ meta: [
    { title: "Your secret gift tag — Secret Santa Draw" },
    { name: "description", content: "Open your private Secret Santa gift tag." },
    { property: "og:title", content: "Your secret gift tag — Secret Santa Draw" },
    { property: "og:description", content: "Open your private Secret Santa gift tag." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: RevealPage,
});

function RevealPage() {
  const { token } = Route.useParams();
  return <Reveal key={token} token={token} />;
}
export function Reveal({ token }: { token: string }) {
  const [shown, setShown] = useState(false);
  // Only the public RPC runs here; never load private exchange tables or picks.
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["my-match", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_match", { _token: token });
      if (error) throw new Error(error.message);
      return data?.[0] ?? null;
    },
    refetchOnWindowFocus: false,
    retry: 1,
    gcTime: 0,
  });
  return <main className="bg-scene relative min-h-screen overflow-hidden px-4 pb-12 text-snow">
    <div className="snowfall pointer-events-none absolute inset-0" aria-hidden />
    <div className="relative mx-auto max-w-lg text-center">
      <ChristmasTree tags={[]} className="h-[350px]" />
      <p className="font-hand text-2xl text-gold">Secret Santa Draw</p>
      {isPending ? <p role="status" className="mt-6">Opening your link…</p> : error ? <div className="mt-6 space-y-4"><p role="alert">Your link couldn't load. Please try again.</p><Button className="min-h-11" onClick={() => { void refetch(); }}>Try again</Button></div> : !data ? <h1 className="mt-6 text-2xl">This link isn't valid.</h1> : !data.recipient_name ? <h1 className="mt-6 text-2xl leading-relaxed">Hi {data.participant_name}. Names haven't been drawn yet. Check back later.</h1> : <>
        <h1 className="mt-5 break-words text-3xl font-semibold">Hi {data.participant_name}.</h1>
        {!shown ? <><p className="mt-3">Make sure nobody else can see your screen.</p><Button className="mt-6 min-h-12 px-7 text-base" onClick={() => setShown(true)}><Gift />Show my match</Button></> : <div className="mt-6 space-y-6" aria-live="polite">
          <div className="reveal-tag relative mx-auto max-w-full px-8 pb-8 pt-12">
            <p className="text-sm">Your gift is for</p>
            <p className="mt-3 break-words font-hand text-5xl leading-tight">{data.recipient_name}</p>
          </div>
          <h2 className="break-words text-xl font-semibold text-gold">{data.exchange_name}</h2>
          <dl className="mx-auto max-w-sm space-y-3 text-left">
            {data.budget && <div className="flex flex-wrap gap-x-3"><dt className="font-semibold text-gold">Budget</dt><dd className="min-w-0 break-words">{data.budget}</dd></div>}
            {data.exchange_date && <div className="flex flex-wrap gap-x-3"><dt className="font-semibold text-gold">Exchange date</dt><dd>{formatExchangeDate(data.exchange_date)}</dd></div>}
            {data.note && <div><dt className="font-semibold text-gold">Note</dt><dd className="mt-1 whitespace-pre-wrap break-words">{data.note}</dd></div>}
          </dl>
          <Button className="min-h-11" onClick={() => setShown(false)}><EyeOff />Hide it</Button>
        </div>}
      </>}
    </div>
  </main>;
}
