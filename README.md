# Blockwake

Build a ship block by block, then take it out to sea. Runs in the browser with no build step.

- **Play locally:** `npm start`, then open http://localhost:8080
- **Run the tests:** `npm ci && npm test`

Without any setup the game runs for guests, with saves kept in their browser. The steps below add sign-in, cloud saves, crews, invites and leaderboards.

## Go live

### 1. Put the site up (GitHub Pages)
1. Push this folder to a GitHub repository on the `main` branch.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Re-run the **Test and deploy** workflow from the **Actions** tab. Your address appears on the finished run.

### 2. Create the backend (Supabase)
1. Create a project at https://supabase.com/dashboard.
2. Open the **SQL Editor**, run each file in `supabase/migrations` once, in number order.
3. Copy the project URL and the **publishable** (or anon) key into `config.js`. Never use the secret or `service_role` key there.
4. Under **Authentication > URL Configuration**, set the **Site URL** to your Pages address and add the same address under **Redirect URLs**.

### 3. Turn on Discord sign-in
1. In Supabase, open **Authentication > Providers > Discord** and copy the callback URL.
2. At https://discord.com/developers, create an application, open **OAuth2**, and add that callback URL as a redirect.
3. Copy the application's client ID and client secret into the Discord panel in Supabase, and turn it on. The secret goes there only, never in this repository.
4. Commit `config.js` and push.

Google, GitHub and Twitch work the same way: enable one in Supabase, then add its name to `providers` in `config.js`.

Email sign-in is off by default, because Supabase's built-in sender only delivers to your own project team. Set up your own SMTP sender in Supabase first, then set `email: true`.

## How it fits together

| File | What it does |
|---|---|
| `core.js` | Blocks, ship meshes, flotation, starter and shop ships |
| `game.js` | Sea, islands, sailing, combat, walking |
| `world.js` | Weather, items, skeletons, jobs, hired crew, your island |
| `ui.js` | Shipyard, HUD, chart, port, controls, local saves |
| `hands.js` | First-person arms, items, animations, the concertina and its tunes |
| `bones.js` | Skeletons and treasure guards |
| `kraken.js` | The storm kraken, pistol balls, and how the view rocks with the ship |
| `deep.js` | Swimming, ladders, sharks, whales, the megalodon, fish, clams, the harpoon |
| `board.js` | Infamy, enemy crews, boarding and plunder, bounty hunters, player battles |
| `island.js` | Your island: plans, the works crew, strongbox runs, thieves, wrecks |
| `room.js` | The casino interior: tables, dice, wheel, reels, cards |
| `town.js` | Harbour Rest on foot, its people, and tying up at a quay |
| `casino.js` | Visiting and running casinos, betting |
| `live.js` | Other captains' ships and people, waving, and chat |
| `net.js` | Sign-in, cloud saves, crews, invites, leaderboards |
| `supabase/migrations` | Tables, access rules and the functions the game may call |

### Things to know
- **Score fairness.** The game runs in the player's browser, so a determined cheater can report false numbers. The database limits how fast a score can climb (250 gold and 2 ships a minute) and never trusts a total outright. That stops silly scores, not patient cheating.
- **Names are public.** Captain and crew names appear on the leaderboards. There is no bad-word filter yet, so rename or delete offenders in the Supabase table editor.
- **The online list is public.** It shows captain names, crews and a rough activity for anyone signed in and playing in the last two and a half minutes. Players can hide themselves under Crews and ranks.
- **Live ships** travel over Supabase Realtime. Each captain has a private topic that only they can send on, set by the policies in `0005_live.sql`. Ships are only sent when they stray from where others expect them, to save messages. Nobody can damage another captain's ship.
- **Chat goes through the database**, which filters words, blocks links, limits speed and then broadcasts. Messages are deleted after about 7 days. Three different captains reporting someone within a day mutes them for an hour. Read the `reports` table in Supabase. To mute someone yourself: `update public.captains set muted_until = now() + interval '7 days' where name = 'Name';`
- **Public names are filtered** against the `blocked_words` table. Add a word with `insert into public.blocked_words values ('word');` in the SQL Editor.
- **Casinos use game gold only.** Every roll and card for visitors happens in the database; owners at their own tables play with worthless house chips dealt in the browser. For visitors, bets are capped by what the vault can pay, and each player can buy at most 3,000 chips a day. Gold won, banked or looted this way never counts on the leaderboards. Purse gold itself still lives in the player's browser, so those daily caps are what limit forged gold. Don't add real-money purchases or cash-outs: that would make it real gambling, with the licensing that brings.
- **Player battles are opt-in.** Only captains who both fly the black flag can hurt each other, and never within 170 m of Harbour Rest. The attacker's game reports a hit and the victim's game checks it (distance, rate, strength) before taking damage, so a cheater can dodge damage but can't deal impossible amounts.
- **Enemies are per player.** Captains see and fight each other, but AI ships, sharks, whales and the kraken are separate in each player's game.

## Licences
`vendor/` holds three.js r128 and supabase-js 2.119.2, both MIT. Their licences are alongside.
