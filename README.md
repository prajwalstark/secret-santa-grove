# Secret Santa Grove

Build "Secret Santa Draw": a private gift-exchange organizer with a festive 3D Christmas-tree look. Use the cloud database and sign-in as this workspace allows. Make every listed feature work end to end. No placeholder data, no lorem ipsum.

WHO USES IT
- One organizer: only the email prajwalstark777@gmail.com may sign up or sign in. Enforce this in the database, not only in the UI: every table's row-level-security policies must check that the signed-in user's email, compared in lower case, equals exactly prajwalstark777@gmail.com, and each row also belongs to that user (owner_id = auth.uid()). Any other account that somehow signs up must be able to read and change nothing. If there is a sign-up hook or trigger, refuse other emails there too. Do not require a confirmed email in a before-insert check on auth.users (that blocks email sign-up); do the verified-email check at sign-in instead.
- Participants have NO accounts. Each participant gets a unique secret link: /reveal/<token>, where the token is at least 128 bits of cryptographic randomness (for example encode(gen_random_bytes(24),'hex')), unique, stored on the participant row.

WHAT THE ORGANIZER CAN DO (signed in)
1. Create, rename and delete exchanges. Each exchange has: name, budget (free text like "$25"), exchange date, a note for everyone, and a "no two people draw each other" rule (on by default).
2. Add and remove participants (names, unique within an exchange, up to 80), and add/remove keep-apart pairs (two participants who must not draw each other, e.g. couples).
3. Secret picks: for any participant, optionally fix who they will draw. Only the organizer can see or change these. They must never appear on reveal pages, in any participant-facing query, or anywhere a participant could see.
4. Draw names. Rules: everyone gives exactly one gift and receives exactly one; nobody draws themselves; keep-apart pairs are respected; with the no-swap rule, A->B and B->A may not both happen. Secret picks are placed first and are exempt from keep-apart pairs; a swap is allowed only if both halves are secret picks. Everyone else is drawn at random around them. If no valid draw exists, show a clear message saying to remove a keep-apart pair or untick the no-swap rule. Needs at least 3 people. Redraw (with a confirmation that warns how many people already opened their link) and reset are available. Links stay the same across redraws. While a draw exists, lock participant and rule editing behind an "Edit" action that clears the draw after confirmation.
5. Send links: for each participant, a "Copy link" button and a "Copy message" button (message text: "Hi <name>! Open your Secret Santa match for <exchange>: <link>. Budget: <budget>. Exchange: <date>. Keep it secret!", leaving out empty fields). Show which participants have opened their link (first_opened_at), e.g. "Opened" / "Not opened yet". Do NOT show anyone's match on the organizer dashboard by default; offer a "Reveal all matches" toggle behind a confirmation.

Use exactly this draw algorithm (randomised backtracking, proven by tests), in TypeScript:

  const SEP = "\u0000";
  function shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // names: participant ids; pairs: [idA, idB][]; fixed: { giverId: recipientId }
  // returns { giverId: recipientId } or null if impossible
  function solve(names: string[], pairs: [string, string][], noSwap: boolean, fixed: Record<string, string> = {}): Record<string, string> | null {
    if (names.length < 2) return null;
    const used0 = new Set<string>();
    for (const [g, r] of Object.entries(fixed)) { if (!names.includes(g) || !names.includes(r) || g === r || used0.has(r)) return null; used0.add(r); }
    const bl = new Set<string>(); pairs.forEach(([a, b]) => { bl.add(a + SEP + b); bl.add(b + SEP + a); });
    const free = names.filter(g => !(g in fixed));
    const deg = (g: string) => names.reduce((k, r) => k + (bl.has(g + SEP + r) ? 1 : 0), 0);
    for (let attempt = 0; attempt < 100; attempt++) {
      const order = shuffle(free.slice()).sort((a, b) => deg(b) - deg(a));
      const res: Record<string, string> = { ...fixed }; const used = new Set(Object.values(fixed)); let steps = 0, capped = false;
      const bt = (i: number): boolean => {
        if (i === order.length) return true;
        if (++steps > 50000) { capped = true; return false; }
        const g = order[i];
        const c = shuffle(names.filter(r => r !== g && !used.has(r) && !bl.has(g + SEP + r) && !(noSwap && res[r] === g)));
        for (const r of c) { res[g] = r; used.add(r); if (bt(i + 1)) return true; if (capped) return false; used.delete(r); delete res[g]; }
        return false;
      };
      if (bt(0)) return res;
      if (!capped) return null;
    }
    return null;
  }

PARTICIPANT REVEAL PAGE (/reveal/<token>, no sign-in)
- Participants must not be able to read any table directly. Anonymous users get no SELECT on any table. Instead create one SECURITY DEFINER database function, e.g. get_my_match(token text), with a fixed search_path, executable by anon, that looks up the participant by exact token and returns ONLY: the participant's own name, the name of the person they are buying for (or null if not drawn yet), the exchange name, budget, date and note. It sets first_opened_at the first time. It must never return secret picks, other participants, other tokens, or anything for a wrong token (return nothing).
- Page flow: "Hi <name>. Make sure nobody else can see your screen." then a "Show my match" button, then a big red paper gift tag with the recipient's name, plus budget, date and note, and a "Hide it" button. If not drawn yet: "Names haven't been drawn yet. Check back later." Unknown token: "This link isn't valid."

STORED DATA
exchanges (owner, name, budget, date, note, no_swap, drawn_at), participants (exchange, name, token, first_opened_at), keep_apart pairs, secret_picks (giver, recipient), assignments (giver, recipient). All organizer-owned and protected as described above.

LOOK AND FEEL
Festive but tidy and mobile first. A night-time pine-green scene (#0e3b2c to #071d15) with a 3D Christmas tree built with CSS 3D transforms: four crossing tiered tree planes, a gold star on top, a spiral gold bead garland, and one paper gift tag per participant hanging on the garland (paper #fffaf0, names in the "Caveat" handwriting font). The tree turns as you scroll and can be dragged; respect prefers-reduced-motion (no spin then). Display font Fredoka, body Inter. Accents: cranberry red #c8102e and gold #f2c14e. On the organizer dashboard, put the tree on one side (pinned on laptops, a band on top on phones) with panels for People, Keep apart, Secret picks, Exchange details and Send links. Support light and dark themes with readable contrast, visible keyboard focus, 44px touch targets, and labelled controls. The reveal page uses the same night scene and gift-tag style.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/f0f45138-8641-4d2d-a655-3446e095f9b4).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
