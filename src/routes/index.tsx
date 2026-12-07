import { createFileRoute, Link } from "@tanstack/react-router";
import { ChristmasTree } from "@/components/ChristmasTree";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Secret Santa Draw — private gift exchange organizer" },
      { name: "description", content: "Draw names, set the rules and send each person a secret link to their match." },
      { property: "og:title", content: "Secret Santa Draw" },
      { property: "og:description", content: "Draw names, set the rules and send each person a secret link to their match." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="bg-scene min-h-screen text-snow">
      <div className="mx-auto grid min-h-screen max-w-5xl items-center gap-6 px-5 py-10 md:grid-cols-2">
        <ChristmasTree tags={["Giver", "Receiver", "Secret", "Surprise", "Gift"]} className="h-[380px] md:h-[460px]" />
        <div>
          <p className="font-hand text-3xl text-gold">Ho ho hush…</p>
          <h1 className="mt-2 text-5xl font-semibold leading-tight">Secret Santa Draw</h1>
          <p className="mt-4 max-w-md text-lg opacity-90">
            Add your people, set who must not draw whom, and send everyone their own secret link.
            Nobody sees anyone else's match — not even you, unless you choose to.
          </p>
          <Link
            to="/auth"
            className="mt-8 inline-flex min-h-11 items-center rounded-full bg-cranberry px-6 font-display text-lg font-semibold text-snow shadow-lg transition hover:brightness-110"
          >
            Organizer sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
