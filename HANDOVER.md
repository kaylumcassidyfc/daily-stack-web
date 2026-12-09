# Daily Stack: handover for the next agent or developer

Everything needed to keep working on the Daily Stack website without the chat it
was built in. Read this first, then `README.md` (owner-facing setup: ads,
sponsors, live leagues, credits).

Last updated: 9 December 2026 (site version: service-worker cache `daily-stack-v12`).

## 1. What it is

Daily Stack is a free daily games website for players in **Ireland**. It's a
static, installable web app (PWA) with no server and no build step.

- **The stack.** Each day, eight quick games, one from each of eight categories:
  World, Film, Games, Music, Words, Numbers, Mind and Knowledge. One of the
  eight is the "star" game and counts double, so the day is out of **900**
  points (8 × 100 + 100). Everyone gets the same stack on the same date
  because puzzles are generated from the date with a seeded random number
  generator. A new stack starts at local midnight.
- **Daily Journey** (`#journey`). A road trip through one country a day
  (161 countries). The player answers five open questions such as "Name a
  river in France" plus one pin drop. Rarer answers drive further. It sits
  beside the stack and doesn't count towards the 900.
- **Footy Grid** (`#footy`). A 3×3 football grid: clubs down the side,
  clubs, countries or "Goalkeeper" across the top. Name a player who fits each
  square, with 12 guesses; rarer players score more (out of 100). There are
  14,357 players from Wikidata and 3,000 pre-checked grids. It also sits
  beside the stack.
- **Unlimited** (`#unlimited`): every game with a fresh random puzzle, plus a
  random road trip (`#trip`) and a random footy grid (`#kickabout`). Practice
  scores never touch the daily total.
- **Other pages and features:**
  - leagues by invite link, with optional live tables through Supabase;
  - a 30-day archive (`#archive`);
  - stats and streaks (`#stats`);
  - settings, with theme and sound (`#settings`);
  - WhatsApp-first sharing.
- **Making money:** ad slots (Google AdSense, not set up yet, so house
  "sponsor us" cards show instead), dated sponsor cards, and a tip link.
  All are configured in `js/config.js`. The README explains each one.

Live site: https://kaylumcassidyfc.github.io/daily-stack-web/
Repo: https://github.com/kaylumcassidyfc/daily-stack-web (branch `main`, GitHub Pages, root folder).

### The owner's goals and preferences

- **Audience:** players in Ireland. Irish content (League of Ireland clubs,
  Irish counties and so on) is welcome. The owner models the site on
  boreen.ie (a daily Irish map game) and krillion.io.
- **Sharing:** WhatsApp is how people share scores and league invites, so
  every share goes WhatsApp-first.
- **Freshness:** things should feel new every day and rarely repeat. Content
  is dealt like a shuffled deck, so nothing repeats until a pool runs out.
- **Money:** the owner wants ads and sponsorships. The next step is a custom
  domain (none bought yet); AdSense rarely approves `github.io` sites.
- **Publishing:** when work is finished, publish it to GitHub (section 6).
  The owner has standing approval for that.
- **New games:** the owner likes daily games in the style of NYT Games and
  LinkedIn Games. Build original takes on a genre, never copies of a named
  game's name, art or look.

## 2. Where everything lives (on the owner's Mac)

```
~/Desktop/Scripts/DailyStack/
├── WebApp/            ← the website (this folder = the repo root). No build step.
├── WebTools/          ← NOT served: build + test + publish scripts (backed up to the repo as tools/)
│   ├── publish.py     ← publishes WebApp/ (+ these tools) to GitHub via the API
│   ├── package.json   ← playwright-core for the browser tests (node_modules is local only)
│   ├── tests/         ← smoke test + Playwright browser tests (see §5)
│   ├── footy/         ← rebuilds data/footy.json + js/footy-index.js from Wikidata
│   └── charts/        ← (in progress) builds the year charts from Wikipedia, see §9
├── DailyStack/, DailyStack.xcodeproj, Backend/, SupportSite/, Tests/, *.md
│                      ← an OLDER native iOS version and its App Store docs. Not the
│                        current focus; the web app has replaced it for now.
```

In the GitHub repo, `tools/` holds a copy of `WebTools/`, minus `node_modules`
and caches.

## 3. How the site works

### Files

| File | Role |
| --- | --- |
| `index.html` | Page shell: top bar (logo, Settings gear), bottom nav (Today, Journey, Footy, Unlimited, Stats…), dialogs |
| `styles.css` | All styling. Chunky "sticker" look: thick ink borders, offset shadows, Fredoka (display) + Nunito (body) fonts in `fonts/`. Light and dark themes via CSS variables |
| `js/app.js` | Router (`location.hash`), screens, saving, results, sharing, leagues UI, stats |
| `js/games.js` | Every stack game: `CATEGORIES`, the `GAMES` list, puzzle generators, the `ENGINES`, `lineupFor`, `puzzleFor` |
| `js/util.js` | Helpers: `$`/`$$`, `esc`, seeded `rng`, `shuffle`, `sample`, `dayNumber`, `addDays`, `judge` (fuzzy answer check), `suggestions`, `timer`, `speedPoints`, `sfx`, `confetti` |
| `js/data.js` | Quiz content: COUNTRIES, FILMS, VIDEO_GAMES, ARTISTS, SONGS, ANAGRAMS, CIPHERS, LINKS, CLUE_DROPS, ODD, EVENTS, ELEMENTS, BOOKS, PASSAGES, CHARACTERS… |
| `js/art.js` | Image links: POSTERS `{title, year, image}`, COVERS `{answer, image, hint}`, ALBUMS `{title, artist, year, image}`, LANDMARKS. Images are hotlinked (Wikimedia, Apple, TMDB, IGDB) |
| `js/world.js`, `data/world.json` | Land borders + 500 cities (Border Hop, Pin Drop); the blank world map |
| `js/journey.js`, `js/journey-index.js`, `data/journey/{ISO}.json` | The Daily Journey |
| `js/footy.js`, `js/footy-index.js`, `data/footy.json` | The Footy Grid (players file loads only when the grid opens) |
| `js/leagues.js`, `setup/leagues.sql` | Leagues: scores travel inside invite links; optional Supabase live sync |
| `js/ads.js`, `js/config.js` | Ad and sponsor slots; owner settings |
| `service-worker.js` | Offline cache. **`CACHE` must be bumped on every publish** (currently `daily-stack-v12`) |
| `manifest.webmanifest`, icons, `og.png` | Install-as-app and link previews |

### Saved data

Everything is saved in `localStorage` under the key `daily-stack-v2`.
Accounts don't exist. The saved state is shaped like this:

```
{ v:2, me:{id,name,avatar}, prefs:{theme,sound}, days:{ "YYYY-MM-DD": { games:{ gameId:{s,…} } … } },
  leagues:[…], practice:{ gameId:{best,plays} }, journeys:{ day:{…} }, trips:{plays,best,seen},
  footy:{ day:{g,c,left,done,s,v} }, kicks:{plays,best}, legacy:[…], seenIntro }
```

`load()` fills in any missing keys from `fresh()`, so new features can add
top-level keys safely.

### The daily lineup (keep it stable)

- `lineupFor(key, dayNum)` in `games.js` picks one game per category. Each
  category cycles through its in-play games in a shuffled order. The order is
  seeded by `lineup|{cat}|{cycle}`, with cycle = `floor(dayNum / len)`.
- The star game comes from the seed `order|{date}`.
- `puzzleFor(gameId, seed)`: a date seed (`YYYY-MM-DD`) gives the daily
  puzzle; any other seed gives an Unlimited puzzle. The game's
  `build(r, deal)` receives:
  - a seeded rng `r`;
  - a dealer `deal(pool, count, {slot, stride})` that hands out items from a
    shuffled deck of the pool. The deck position is the game's appearance
    number, so nothing repeats until the pool is used up.

**Golden rule: a date's stack must never change once people may have played
it.** New games get `since: "<tomorrow's date>"`, which `inPlay()` respects.
Adding or removing games changes `len` for a category and so reshuffles
*future* days, which is fine, but never past days or today. To retire a game
from the daily stack while keeping it in Unlimited, give it
`until: "<date>"` (planned; see §9).

After any change to `games.js`, check that today's and past lineups and
puzzles are unchanged. Compare against a backup copy of the old file:

```js
lineupFor(d, dayNumber(d))
JSON.stringify(puzzleFor(id, d))
```

### Engines

Each game names an engine. An engine has the signature
`ENGINES[name](host, puzzle, api)` and returns a cleanup function. The `api`
object provides:

- `finish(score0to100, lines, extra)`
- `feedback(good, text, big, ms)`
- `later(fn, ms)`, a timeout the app clears when the game closes
- `onKey`, a keyboard handler the engine can set
- `answers()`, which lists the solutions for the "show answers" option

Engine helpers: `hud()`, `setHud()`, `CLOCK` plus `ticker()`, `answerBox()`
and `wireAnswer()` (a text box with suggestions), and `timer()`.

| Engine | What it does | Games |
| --- | --- | --- |
| duel | 6 head-to-heads, pick the bigger value | Globe Duel, Box Office Bet, Rating Battle |
| sprint | 40–45 s of 4-choice questions with combos | Capital Rush, Flag Frenzy, Quick Maths, Colour Clash, Element Sprint |
| sort | Drag 5 items into order; score = correctly ordered pairs | Release Run, Box Office Blitz, Release Quest, Timeline, Shelf Run |
| peek | An image uncovers tile by tile; type the answer | World Window, Poster Peek, Cover Peek, Album Peek |
| clues | Typed answers with clue ladders or hints | Who's the Artist?, Lyric Line, Triple Link, Clue Drop, Passage Hunt, Character File |
| yearguess | Dial in the year | Time Machine |
| target | Combine tiles with + − × ÷ to reach a target | Target Stack |
| memory | Remember the glowing tiles | Memory Grid |
| cipher | Six-letter word with checks | Cipher Six |
| anagram | Unscramble five words | Anagram Sprint |
| quiz | 4-choice rounds | Pattern Pulse, Odd Orbit |
| hop | Chain of bordering countries | Border Hop |
| pindrop | Tap cities on a blank map | Pin Drop |
| sudoku | 6×6 with one solution | Grid Lock |
| vowels | Names with the vowels removed | No Vowels |
| crowns | One crown per row, column and colour, none touching (one-solution generator) | Crowns |
| trail | One path through every square, numbers in order (one-solution generator) | Number Trail |

That's 36 games as of v12. Games joined the daily stack on these dates: Border
Hop, Pin Drop, Grid Lock and No Vowels on 2026-12-07; Crowns and Number Trail
on 2026-12-08.

### Daily Journey (`journey.js`)

- **Country of the day:** `journeyIso(day)` deals from `JOURNEY_COUNTRIES`.
- **Questions:** `questionsFor` builds them from the country's map file.
- **Checking answers:** `check()` accepts typos and surnames.
- **Rarity:** tiers run Common 8%, Uncommon 12%, Rare 15%, Epic 18% and
  Legendary 20% of the route.
- **Data:** answer lists come from Wikidata, map outlines from Natural Earth,
  and towns from GeoNames. The builders that made the `data/journey/` files
  were one-off scripts and weren't kept. Leave those files as they are.

### Footy Grid (`footy.js`)

- **Grid of the day:** `gridFor(day)` deals from `GRIDS` in `footy-index.js`.
  `TEAMS` holds 104 clubs, nations and "Goalkeeper".
- **Players:** `data/footy.json` is `{v:1, p:[[name, born, fame, [teamIdx…], aliases?]…]}`.
- **Search:** every typed word must be the start of a word in the player's
  name. Results are ranked by exact match, then fame.
- **Rarity:** `f` is the share of valid answers that are better known than
  the player chosen. Below 0.1 is Common, then Uncommon (below 0.3), Rare
  (below 0.55), Epic (below 0.8), and Legendary above that. A square scores
  8 + tier.
- **Saved data:** `state.footy[day]` holds the daily grid; `state.kicks`
  holds random grids.
- **Rebuilding:** `WebTools/footy/` (see the README section "Refreshing the
  football players").
  - It queries Wikidata through **QLever** (https://qlever.dev/api/wikidata).
  - Use `p:P54/ps:P54` and drop deprecated rank, because `wdt:` returns
    preferred-rank statements only.
  - Men's national teams are class `Q135408445`.

## 4. Content and data sources (credits must stay)

- **Wikidata (CC0):** Journey answers, footballers.
- **Natural Earth (public domain):** maps.
- **GeoNames (CC BY 4.0):** towns and borders.
- **Wikipedia (CC BY-SA):** planned year charts.
- **flagcdn.com:** flags.
- **Images:** hotlinked posters and covers.

Credits are listed in `README.md` and `privacy.html` and under maps and grids
in the app.

## 5. Running and testing

```sh
cd ~/Desktop/Scripts/DailyStack/WebApp && python3 -m http.server 8765   # tests expect port 8765
```

Then open http://localhost:8765. Opening `index.html` straight from Finder
won't work.

Browser tests use **playwright-core** driving the installed Google Chrome, at
`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. If
`WebTools/node_modules` is missing, run `npm install` in `WebTools/`. Run the
tests from `WebTools/tests/`. Screenshots go to `WebTools/tests/shots/`.

| Test | What it checks |
| --- | --- |
| `node smoke.mjs` | No browser. Builds 400 lineups and 150 puzzles per game and checks invariants: 8 categories, no ties in duels, sudoku has one solution… Must print 0 problems |
| `node lineups.mjs 2026-12-09 5` | Prints lineups for a date range, to eyeball rotations |
| `node flow.mjs` | First visit, play, results, home, summary, profile, share sheet, leagues, join |
| `node play.mjs` | Opens every game in Unlimited and screenshots it |
| `node pages.mjs` | Every page in light and dark, plus privacy.html; checks for console errors |
| `node new_games.mjs` | Border Hop, Pin Drop, Grid Lock, No Vowels |
| `node puzzles_test.mjs` | Crowns and Number Trail |
| `node footy_test.mjs` | Footy Grid on phone and desktop, dark mode |
| `node journey_open.mjs phone "#journey" dark` | Plays a whole Journey (arguments: device, hash, theme) |
| `node sw_check.mjs` | Service worker installs, caches, and works offline |
| `node live_check.mjs` | Checks the **live** site after publishing |

Notes on the tests:

- Engines animate the score count-up, so wait about 1.2 s before reading a
  final score in a test.
- Run commands one at a time. zsh doesn't word-split a variable in a `for`
  loop, so a loop over a space-separated list passes it as one argument.

## 6. Publishing (git CLI doesn't work on this Mac)

The `git` command fails because the Xcode licence isn't accepted, so
publishing goes through the GitHub API with the logged-in `gh` CLI:

1. Bump `CACHE` in `WebApp/service-worker.js` (for example `daily-stack-v12`
   → `v13`). Add any new JS or data file the app needs offline to `CORE`
   in the same file.
2. Add any **new file** to the `SITE` list (site files) or `TOOLS` list
   (tools) in `WebTools/publish.py`. Only listed files are uploaded. An
   explicit list is deliberate: a folder walk was blocked by the agent's
   safety checks.
3. Run the tests (§5). Smoke must show 0 problems, and today's stack must be
   unchanged.
4. Write a commit message to a text file. End it with a
   `Co-Authored-By: Claude …` line when an agent made the change.
5. `python3 ~/Desktop/Scripts/DailyStack/WebTools/publish.py message.txt`
   creates one commit on `main` from blobs, then a tree, then a commit, then
   a ref update.
6. Check the Pages build:
   `gh api repos/kaylumcassidyfc/daily-stack-web/pages/builds/latest`.
   Then run `node live_check.mjs`.

## 7. Rules and gotchas

- **Today's stack is frozen** (§3). New games get `since` = tomorrow.
- **Never send the owner's email or personal details to outside services.**
  Scripts use the generic user agent `DailyStackContentBuilder/1.0`.
- **Wikipedia rate-limits anonymous scripts** quickly (HTTP 429, about 40 s
  `Retry-After`). `WebTools/charts/wiki.py` fetches one request at a time with
  a pause, honours `Retry-After`, and caches everything. Batch article data
  through the action API (`titles=A|B|…`).
- **QLever** (Wikidata SPARQL) has been reliable and fast for big queries.
- **Original games only.** Use a genre or mechanic in a new form (grouping
  words, themed word search, hidden-sum equations, star-battle puzzles,
  higher or lower). Never copy a specific game's name, characters, art or
  look.
- **Keep answers unambiguous.** Generators verify one solution (Grid Lock,
  Crowns, Number Trail), and sort games reject items that share a year.
- **Scratch files** go in the session scratchpad, never `/tmp`.
- **Ads** never cover a game or interrupt a round.

## 8. History

- **Up to v11:**
  - the stack and its engines;
  - the Daily Journey, with open answers and rarity;
  - WhatsApp share sheet, leagues by link, daily score and streaks;
  - ad, sponsor and tip slots;
  - Border Hop, Pin Drop, Grid Lock and No Vowels (2026-12-07).
- **v12 (7 December 2026):**
  - the Footy Grid (new Footy tab);
  - Crowns and Number Trail (daily from 2026-12-08);
  - Settings moved to a top-bar gear;
  - 192px icon, app shortcuts, canonical link, README and privacy credits.
- **9 December 2026:** this handover file, durable tools in `WebTools/`
  (publish script and tests), and a tools backup in the repo.

## 9. In progress / next (as of 9 December 2026)

The owner asked for every game to be reviewed and improved, new daily games
in the style of NYT and LinkedIn puzzles, and the site to be "as fun as
possible". Specifically, they want the box office game and the video game
game to work like boxofficega.me.

That game shows the top-5 chart for a historical box-office weekend with the
titles hidden. Rows show rank, last week's rank, distributor, weekend gross,
total gross and weeks in release. You type film titles to uncover rows, each
film is worth points, hints cost points, and 10 wrong guesses ends it, with
bonus points for misses left.

Plan (all new games use `since: "2026-12-10"` or later):

1. **Chart games** (replace Box Office Bet and Rating Battle in the daily
   stack, keep them in Unlimited):
   - **Film:** "the top 5 films of YEAR at the worldwide box office", from
     Wikipedia "YEAR in film" › *Highest-grossing films* (1982 onwards).
   - **Video games:** "the best-reviewed games of YEAR", from "YEAR in video
     games" › *Critically acclaimed games/titles*. Dedupe, drop ports and
     remasters, and keep only well-known games.
   - **Hints per title,** each costing points: genre, release month,
     director or developer, stars or series, a blurred poster or cover, a
     one-line story.
   - **Builder:** `WebTools/charts/` (`wiki.py` is the polite fetcher). The
     year pages are already cached in `charts/cache/`.
2. **Art in the face-off and sort games:**
   - posters and covers on Release Run, Box Office Blitz and Release Quest,
     and in Time Machine;
   - a placeholder tile where no art exists, so puzzles don't change.
3. **Pattern Pulse:** typed answers with a keypad instead of four choices,
   from 2026-12-10 only, because it's today's star game.
4. **Retire Odd Orbit** from the daily stack (add `until` to `inPlay`) and
   keep it in Unlimited.
5. **New games:**
   - **"Sorted"** (Mind): 16 words, four hidden groups.
     - Word bank: hand-written categories with levels 1–4 and domain tags.
     - Uniqueness: a checker counts valid partitions, and only puzzles with
       exactly one are used.
     - Mistakes: 4 allowed, with a "one away" message.
     - Colours: gold, teal, orange and purple, so it doesn't copy another
       game's look.
   - **"Theme Hunt"** (Words): a themed letter grid. Words are snaked through
     a Hamiltonian path and cut to the words' lengths. Trace the words; hints
     cost points.
   - **"Sum Thing"** (Numbers): find the hidden 8-character equation in 6
     tries, with right, misplaced and absent feedback and an on-screen keypad.
   - **"Album Run"** (Music): sort five albums by year, with covers.
6. **Trophies and achievements** on the Stats page.
7. **Then:**
   - update README, privacy and the game count;
   - bump the cache to `v13`;
   - add new files to `publish.py`;
   - run every test, publish, and check the live site.

Update this section when items are done.
