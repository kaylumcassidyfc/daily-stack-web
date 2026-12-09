# Daily Stack (web)

Eight quick games every day, one from each category: World, Film, Games, Music,
Words, Numbers, Mind and Knowledge. Plus the Daily Journey, a road trip across a
different country every day, and the Footy Grid, a new 3×3 football grid every
day. It runs in any browser on a phone, tablet or
computer, and people can add it to their home screen like an app.

Play: https://kaylumcassidyfc.github.io/daily-stack-web/

## What's in it

- **42 games, 8 a day.** Each category has 3 to 7 games in the daily rotation, so
  the same game never shows up two days running. One game a day is worth double.
  Border Hop, Pin Drop, Grid Lock and No Vowels joined the daily lineup on
  7 December 2026; Crowns and Number Trail on 8 December. On 10 December six more
  join: Sorted (sixteen words, four hidden groups), Sum Thing (crack a hidden
  sum in six tries), Theme Hunt (trace the theme words on a letter board),
  Album Run, Box Office Top 5 and Critics' Top 5 (name a year's top five
  films or best-reviewed games, with hints that cost points). Box Office Bet,
  Rating Battle and Odd Orbit leave the daily rotation that day but stay in
  Unlimited. New games are in Unlimited straight away, marked "New".
- **Fresh puzzles every day.** Puzzles are generated from the date, so everyone
  gets the same stack on the same day without a server. A new stack starts at
  local midnight.
- **Daily Journey.** One country a day and five open questions about it, like
  "Name a river in France" or "Name a famous person born in Brazil", plus one
  "drop a pin on the map". There are no multiple-choice answers: type anything
  that fits, and the rarer your answer, the further you drive (Common 8%,
  Uncommon 12%, Rare 15%, Epic 18%, Legendary 20% of the route). Typos and
  surnames are accepted. 161 countries, dealt like a deck, so each comes round
  about twice a year. Random trips in Unlimited. It sits beside the stack and
  doesn't change the 900-point total or leagues.
- **Footy Grid.** Three clubs down the side, three clubs, countries or
  "Goalkeeper" across the top. Name a player who fits each square: any
  first-team spell counts, loans included. 12 guesses for 9 squares, each player
  once, and rarer players score more (the same Common to Legendary tiers as the
  Journey). About 14,000 players from Wikidata, and 3,000 checked grids dealt
  like a deck: every square has several real answers, at least two of them well
  known. Ireland and the League of Ireland clubs come up often. Random grids in
  Unlimited. Like the Journey, it sits beside the stack.
- **Share to WhatsApp.** Every share shows the message first, then WhatsApp,
  Copy or the phone's share menu: for the day, each game, the Journey, the
  Footy Grid and league invites.
- **Leagues by link.** Start a league, send the link to a group chat, and the
  table updates whenever someone opens a newer link. Optional live tables are
  described below.
- **Unlimited mode** to replay any game with new puzzles, plus a 30-day archive,
  streaks, stats, light and dark themes, and sound effects.
- **Trophies.** 18 to collect on the Stats page (full stacks, perfect scores,
  streaks, Legendary answers, trying every game and more), each with a
  progress bar. They count everything played before they existed, and a new
  one pops up as soon as it's earned.
- **Ad and sponsor slots** that never cover a game: on the home page and on
  the results screen after each game.

## Run it on your computer

No build step. From this folder:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` straight from Finder
won't work, because browsers block the scripts from a file.

## Files

| Path | What it does |
| --- | --- |
| `index.html`, `styles.css` | Page shell and all styling |
| `js/app.js` | Screens, saving, leagues UI, sharing |
| `js/games.js` | The 42 games, the daily lineup, scoring |
| `js/wordbank.js` | Sorted's groups and Theme Hunt's themes |
| `js/charts-index.js`, `data/charts.json` | Yearly box office and best-reviewed games charts (from Wikipedia), loaded when a chart game opens |
| `js/data.js` | Quiz content: films, games, countries, words and so on |
| `js/art.js` | Picture links for poster, cover, album and landmark games |
| `js/journey.js` | The Daily Journey: questions, the map, the drive |
| `js/journey-index.js`, `data/journey/` | Journey countries and one small map file per country, with its answer lists |
| `js/world.js`, `data/world.json` | Land borders and 500 cities for Border Hop and Pin Drop; the blank world map |
| `js/footy.js` | The Footy Grid page, player search and rarity |
| `js/footy-index.js`, `data/footy.json` | The grid's clubs, countries and 3,000 grids; the players (loaded when the grid opens) |
| `js/leagues.js` | League tables, invite links, optional live sync |
| `js/ads.js` | Ad slots, sponsor cards |
| `js/config.js` | **Your settings**: ads, sponsors, tip link, live leagues |
| `setup/leagues.sql` | Database setup for live leagues |
| `service-worker.js` | Offline support. Bump `CACHE` when you publish changes |

## Making money

All of these are switched on in `js/config.js`. Until you fill them in, each ad
slot shows a "Sponsor a Daily Stack" card that emails you.

### 1. Google AdSense

1. **Get your own domain** (for example dailystack.ie, about €10–20 a year).
   AdSense rarely approves `github.io` addresses, and it needs an `ads.txt`
   file at the root of the domain. In the GitHub repo go to Settings → Pages →
   Custom domain, enter it, and follow GitHub's DNS steps. Then change
   `siteUrl` in `js/config.js` and the `og:` links in `index.html`.
2. Sign up at https://adsense.google.com and add the site. Google gives you a
   publisher ID like `ca-pub-1234567890123456`.
3. Create a file called `ads.txt` in this folder containing the line AdSense
   shows you (it looks like `google.com, pub-…, DIRECT, f08c47fec0942fa0`).
4. In AdSense go to **Privacy & messaging** and turn on the **European
   regulations** message. Ireland is in the EU, so Google requires a consent
   message before it will show ads to EU, UK and Swiss visitors.
5. In AdSense go to **Ads → By ad unit** and create two **Display** units.
   Paste the publisher ID and the two slot numbers into `config.js`:

   ```js
   ads: {
     adsenseClient: "ca-pub-1234567890123456",
     slots: { feed: "1111111111", result: "2222222222" },
     houseAds: true
   },
   ```

Approval usually takes a few days to a couple of weeks, and the site needs some
real visitors first.

### 2. Selling sponsorships yourself

Local businesses can sponsor a day or a week. Add them to `sponsors` and a
"Today's stack is brought to you by…" card appears on those dates:

```js
sponsors: [
  { from: "2026-12-08", to: "2026-12-14", name: "Bean There Café", line: "Fresh coffee on Main St", url: "https://example.com" }
],
```

Daily Stack runs no tracking of its own, so ask your host or use a privacy-friendly
counter (such as Plausible or GoatCounter) if you want visitor numbers to quote
to sponsors. Add any new tool to `privacy.html`.

### 3. Tips

Set `tipUrl` to a Ko-fi, Buy Me a Coffee or Stripe payment link and a "Buy us a
coffee" line appears on the end-of-day results.

## Live league tables (optional)

Leagues already work through links. For tables that update without sharing
links:

1. Create a free project at https://supabase.com.
2. Open **SQL Editor**, paste in `setup/leagues.sql` and press **Run**.
3. In **Project Settings → API**, copy the Project URL and the publishable
   (anon) key into `live` in `js/config.js`.

This also adds an **Everyone** table on the Leagues page. There are no
accounts, so scores work on trust.

## Publishing changes

The live site is the `daily-stack-web` repo on GitHub Pages. After changing
anything:

1. Bump `CACHE` in `service-worker.js` (for example `daily-stack-v9` →
   `daily-stack-v10`), so returning players get the new version.
2. Commit and push to the `main` branch. Pages updates within a minute or two.

## Credits

Daily Journey and Pin Drop maps use [Natural Earth](https://www.naturalearthdata.com/)
outlines (public domain). Towns, cities and land borders come from
[GeoNames](https://www.geonames.org/) (CC BY 4.0). Journey answer lists and how
well known each city is come from [Wikidata](https://www.wikidata.org/) (CC0).
The Footy Grid's players, clubs and countries come from Wikidata too (CC0);
club badges are drawn as plain colour circles, so no club crests are used.
The credit lines under each Journey map and the Footy Grid must stay.

## Adding content

Most games draw from lists in `js/data.js`; picture games use `js/art.js`.
Each game deals from its list like a shuffled deck, so nothing comes back until
the whole list has been used: the bigger the list, the longer between repeats.
Add a film, country, word or event in the same format as its neighbours and it
joins the deck. Keep answers unambiguous: puzzles are checked so that, for
example, two items in a sort game never share a year.

### Refreshing the football players

Transfers happen, so rebuild `data/footy.json` and `js/footy-index.js` now
and then (say, after each transfer window). The scripts are in
`../WebTools/footy/`: run `python3 make_lists.py`, `python3 fetch.py` (it
downloads from Wikidata's public QLever endpoint), then
`python3 build_footy.py`, and copy the two files from `out/` into place. The
grids get rebuilt as well, so publish both files together.

Support: dailystackgame@gmail.com
