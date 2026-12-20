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
| `navy.js` | The Royal Navy: wanted stars, fleets from a cutter to a first-rate, and pirate men-of-war |
| `island.js` | Your island: plans, the works crew, strongbox runs, thieves, wrecks |
| `flags.js` | Drawing your own flag, and flying it from ships, islands and the chart |
| `treasures.js` | Every showpiece: rides, games, rares, trophies and relics, and the island ground colours |
| `showcase.js` | Using the furniture, music, parties, visiting, guest books, relics, naming your island |
| `decor.js` | Decorations you place on your island, and the big flag on its peak |
| `room.js` | The casino interior: tables, dice, wheel, reels, cards |
| `town.js` | Harbour Rest on foot, its people, and tying up at a quay |
| `market.js` | Each townsperson's counter: goods, gear, the vault, maps, the daily order |
| `hall.js` | Walk into an island's main building and furnish it |
| `crew.js` | Carpenter, crew and boarders shown on other captains' ships, helping fight boarders, hacking through decks |
| `sound.js` | Volume settings, weather, creaks, gulls and footsteps |
| `ledger.js` | Your money screen, and the ticker of captains' offers |
| `outposts.js` | Two trading posts out at sea, and the sloop that delivers goods you bought |
| `fishing.js` | The fishing rod, fish, fish barrels and selling your catch |
| `bank.js` | The walk-in bank: vault, loans, savings, and selling buildings and islands |
| `trade.js` | Planks, iron, canvas and fire shot: prices, paid production at island works, refits, camps and the captains' market |
| `mates.js` | Hired fighters, and the jointed pirate figures |
| `fort.js` | Blackrib Fort: the garrison, waves, boss and sharing the fight between captains |
| `casino.js` | Visiting and running casinos, betting |
| `live.js` | Other captains' ships and people, waving, and chat |
| `fleet.js` | One set of enemies for nearby captains: who runs each one, hits, handovers, islands and guests |
| `isles.js` | Who owns which island, settlements in the world, island details on the chart |
| `net.js` | Sign-in, cloud saves, crews, invites, leaderboards |
| `supabase/migrations` | Tables, access rules and the functions the game may call |

### Things to know
- **Score fairness.** The game runs in the player's browser, so a determined cheater can report false numbers. The database limits how fast a score can climb (250 gold and 2 ships a minute) and never trusts a total outright. That stops silly scores, not patient cheating.
- **Names are public.** Captain and crew names appear on the leaderboards. There is no bad-word filter yet, so rename or delete offenders in the Supabase table editor.
- **The online list is public.** It shows captain names, crews and a rough activity for anyone signed in and playing in the last two and a half minutes. Players can hide themselves under Crews and ranks.
- **Live ships** travel over Supabase Realtime. Each captain has a private topic that only they can send on, set by the policies in `0005_live.sql`. Ships are only sent when they stray from where others expect them, to save messages.
- **Chat goes through the database**, which filters words, blocks links, limits speed and then broadcasts. Messages are deleted after about 7 days. Three different captains reporting someone within a day mutes them for an hour. Read the `reports` table in Supabase. To mute someone yourself: `update public.captains set muted_until = now() + interval '7 days' where name = 'Name';`
- **Public names are filtered** against the `blocked_words` table. Add a word with `insert into public.blocked_words values ('word');` in the SQL Editor.
- **Casinos use game gold only.** Every roll and card for visitors happens in the database; owners at their own tables play with worthless house chips dealt in the browser. For visitors, bets are capped by what the vault can pay, and each player can buy at most 3,000 chips a day. Gold won, banked or looted this way never counts on the leaderboards. Purse gold itself still lives in the player's browser, so those daily caps are what limit forged gold. Don't add real-money purchases or cash-outs: that would make it real gambling, with the licensing that brings.
- **Player battles.** The black flag goes up by itself once a signed-in captain has sunk three ships, and B lowers it for good ("sail in peace"). Only captains who both fly it can hurt each other, never within 170 m of Harbour Rest, at an island that welcomes them, or while fighting the kraken together. The attacker's game reports a hit and the victim's game checks it before taking damage.
- **Shared enemies.** Ships, sharks, whales, the megalodon and the kraken are shared by captains within about 700 m. Each one is run by one captain's game and copied by the others, and passes to whoever it is dealing with. Hits on a copy are sent to the owner, who checks distance and rate. Treasure marks, floating crates and jobs are still your own.
- **Islands** are registered in the `isles` table: one captain per island, twelve in all. Buying goes through `isle_claim`, and someone whose island turns out to be taken is moved to the nearest free one with their buildings. An island whose owner hasn't played for 60 days can be claimed. Captains who aren't signed in only have an island in their own game. The owner's flag, decorations, island name, look and guest book are stored with the deed (`0007_showpieces.sql`), so islands can be visited while their owner is away.
- **Guest books** use set phrases, so there's nothing to moderate. Island names go through the same word filter as captain names. To clear one: `update public.isles set title = null where isle = 4;`
- **Relics** are the only truly unique things: one row each in `relics`. Taking one costs 25% more than the last price and refunds the last owner. The gold itself still lives in the player's save, like everything else, so a determined cheater could fake having it. To reset one: `update public.relics set owner = null, price = 25000 where k = 'crown';`
- **The smuggler's rares** rotate weekly by date. Add one by giving an item `tier: 2` in `treasures.js`. Add new items at the end of a list only: islands are saved by item number.
- **Flags are drawn by players** and other captains see them. There's no automatic check on what they draw. To take one down: `update public.isles set flag = 'none' where owner = (select id from public.captains where name = 'Name');` The captain can draw another.
- **The map** is set at the top of `game.js`: `WORLD` is its radius and `FAR` spreads the islands out. Everyone needs the same version to see the islands in the same places.

## Licences
`vendor/` holds three.js r128 and supabase-js 2.119.2, both MIT. Their licences are alongside.
