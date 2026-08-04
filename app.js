"use strict";

const SUPPORT_EMAIL = "dailystackgame@gmail.com";
const MAX_SCORE = 2300;
const PUZZLE_VERSION = "hard-rotation-v1";
const COLORS = { movie: "#55e6b3", game: "#a271ff", music: "#ef5797", general: "#4ea8ff", books: "#ff8b45", fun: "#e9d45a" };
const ICONS = { rank: "▥", peek: "▣", order: "➜", battle: "↕", recall: "⌕", quiz: "◆", text: "✎", clues: "✦", cipher: "⌁" };

const movieCatalog = [
  ["Avengers: Endgame", 2798.5, 2019], ["Avatar", 2923.7, 2009], ["Titanic", 2264.7, 1997],
  ["Star Wars: The Force Awakens", 2071.3, 2015], ["Avengers: Infinity War", 2048.4, 2018],
  ["Spider-Man: No Way Home", 1921.8, 2021], ["Inside Out 2", 1698.9, 2024],
  ["Jurassic World", 1671.5, 2015], ["The Lion King (2019)", 1662.0, 2019],
  ["Top Gun: Maverick", 1495.7, 2022], ["Barbie", 1446.9, 2023],
  ["The Super Mario Bros. Movie", 1360.9, 2023], ["Black Panther", 1349.9, 2018]
].map(([label, value, year]) => ({ label, value, year, hint: `${year} • worldwide gross about $${Math.round(value)}m` }));

const gameCatalog = [
  ["Super Mario Odyssey", 97, 2017], ["The Legend of Zelda: Breath of the Wild", 96, 2017],
  ["Baldur’s Gate 3", 96, 2023], ["Elden Ring", 95, 2022], ["Red Dead Redemption 2", 95, 2018],
  ["The Last of Us", 94, 2013], ["Hades", 93, 2020], ["BioShock", 93, 2007],
  ["Mass Effect 2", 93, 2010], ["Disco Elysium", 91, 2019], ["Undertale", 90, 2015],
  ["Stardew Valley", 89, 2016], ["Minecraft", 86, 2011], ["Control", 85, 2019]
].map(([label, value, year]) => ({ label, value, year, hint: `${year} • reported rating ${value}/100` }));

const moviePeeks = [
  { answer: "Titanic", image: "https://image.tmdb.org/t/p/w500/9xjZS2rlVxm8SFx8kPC3aIGCOYQ.jpg", hint: "A priceless necklace and an ill-fated voyage." },
  { answer: "E.T. the Extra-Terrestrial", image: "https://image.tmdb.org/t/p/w500/an0nD6uq6byfxXCfk6lQBzdL2J1.jpg", hint: "A stranded visitor wants to phone home." },
  { answer: "Jurassic Park", image: "https://image.tmdb.org/t/p/w500/b1xCNnyrPebIc7EWNZIa6jhb1Ww.jpg", hint: "Scientists discover that life finds a way." },
  { answer: "Jaws", image: "https://image.tmdb.org/t/p/w500/lxM6kqilAdpdhqUl2biYp5frUxE.jpg", hint: "A seaside town needs a bigger boat." },
  { answer: "The Matrix", image: "https://image.tmdb.org/t/p/w500/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg", hint: "Reality is not quite what it seems." },
  { answer: "Home Alone", image: "https://image.tmdb.org/t/p/w500/onTSipZ8R3bliBdKfPtsDuHTdlL.jpg", hint: "One child, two burglars, many traps." },
  { answer: "Up", image: "https://image.tmdb.org/t/p/w500/mFvoEwSfLqbcWwFsDjQebn9bzFe.jpg", hint: "A house travels to South America." },
  { answer: "Rocky", image: "https://image.tmdb.org/t/p/w500/aYtBYWqCdUqcnoodWJdcTG3pFev.jpg", hint: "A Philadelphia underdog gets one shot." },
  { answer: "Ghostbusters", image: "https://image.tmdb.org/t/p/w500/7E8nLijS9AwwUEPu2oFYOVKhdFA.jpg", hint: "Who are you going to call?" }
];

const gamePeeks = [
  { answer: "Super Mario Odyssey", image: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1mxf.jpg", hint: "A globe-trotting adventure with a helpful red hat." },
  { answer: "Portal 2", image: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1rs4.jpg", hint: "Aperture Science promises cake after the tests." },
  { answer: "Minecraft", image: "https://images.igdb.com/igdb/image/upload/t_cover_big/co8fu7.jpg", hint: "Build, explore and survive one block at a time." },
  { answer: "The Legend of Zelda: Breath of the Wild", image: "https://images.igdb.com/igdb/image/upload/t_cover_big/co3p2d.jpg", hint: "Wake after a century and save Hyrule." },
  { answer: "Among Us", image: "https://images.igdb.com/igdb/image/upload/t_cover_big/co2c4f.jpg", hint: "An impostor hides among the crew." },
  { answer: "Rocket League", image: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1u8u.jpg", hint: "Football played by cars with boost." }
];

const albums = [
  { answer: "Rumours", image: "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/4d/13/ba/4d13bac3-d3d5-7581-2c74-034219eadf2b/081227970949.jpg/600x600bb.jpg", hint: "Fleetwood Mac • 1977" },
  { answer: "Thriller", image: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/32/4f/fd/324ffda2-9e51-8f6a-0c2d-c6fd2b41ac55/074643811224.jpg/600x600bb.jpg", hint: "Michael Jackson • 1982" },
  { answer: "1989", image: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/89/4a/4a/894a4ab9-b0b0-9ea5-ca41-8da0b9b79453/14UMDIM03405.rgb.jpg/600x600bb.jpg", hint: "Taylor Swift • 2014" },
  { answer: "Back to Black", image: "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/cf/3f/09/cf3f0994-980d-d8ed-088d-ae89af256b73/15UMGIM24224.rgb.jpg/600x600bb.jpg", hint: "Amy Winehouse • 2006" },
  { answer: "Random Access Memories", image: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/600x600bb.jpg", hint: "Daft Punk • 2013" },
  { answer: "Abbey Road", image: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/48/53/43/485343e3-dd6a-0034-faec-f4b6403f8108/13UMGIM63890.rgb.jpg/600x600bb.jpg", hint: "The Beatles • 1969" }
];

const worldPhotos = [
  { answer: "Greece", image: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Panoramic_view_of_Oia%2C_Santorini_island_%28Thira%29%2C_Greece.jpg/960px-Panoramic_view_of_Oia%2C_Santorini_island_%28Thira%29%2C_Greece.jpg", hint: "Southern Europe • Aegean Sea" },
  { answer: "Japan", image: "https://commons.wikimedia.org/wiki/Special:Redirect/file/Lake_Kawaguchiko_Sakura_Mount_Fuji_4.JPG?width=960", hint: "East Asia • island nation" },
  { answer: "Peru", image: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/99_-_Machu_Picchu_-_Juin_2009.edit3.jpg/960px-99_-_Machu_Picchu_-_Juin_2009.edit3.jpg", hint: "South America • Andes" },
  { answer: "Jordan", image: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/The_Treasury%2C_Petra%2C_Jordan1.jpg/960px-The_Treasury%2C_Petra%2C_Jordan1.jpg", hint: "Middle East • Petra" },
  { answer: "Austria", image: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/Panoramic_view_of_Hallstatt_village_and_shoreline_from_lake.jpg/960px-Panoramic_view_of_Hallstatt_village_and_shoreline_from_lake.jpg", hint: "Central Europe • Alpine" }
];

const flags = [
  ["🇪🇪", "Estonia", "A Baltic country whose capital is Tallinn."], ["🇬🇭", "Ghana", "Its flag includes a black star."],
  ["🇺🇾", "Uruguay", "Between Brazil and Argentina."], ["🇳🇵", "Nepal", "The only non-rectangular national flag."],
  ["🇯🇲", "Jamaica", "A Caribbean flag with a gold saltire."], ["🇰🇷", "South Korea", "Its flag is called the Taegeukgi."],
  ["🇲🇦", "Morocco", "A green star sits on a red field."], ["🇨🇦", "Canada", "A maple leaf is at its centre."],
  ["🇰🇪", "Kenya", "Includes a Maasai shield and spears."], ["🇫🇮", "Finland", "A blue Nordic cross on white."],
  ["🇸🇬", "Singapore", "A crescent and five stars in the upper half."], ["🇸🇮", "Slovenia", "Its coat of arms shows Mount Triglav."]
].map(([flag, answer, hint]) => ({ prompt: `<span style="font-size:72px">${flag}</span>`, answer, hint }));

const songClues = [
  ["A city feels cold and empty without someone beside the narrator.", "Blinding Lights", "The Weeknd • synth-pop • 2019"],
  ["A seventeen-year-old is encouraged to dance and enjoy Friday night.", "Dancing Queen", "ABBA • disco • 1976"],
  ["A breakup is compared to a fire beginning deep in the singer’s heart.", "Rolling in the Deep", "Adele • album 21"],
  ["Jealousy grows as a romantic encounter is imagined.", "Mr. Brightside", "The Killers • 2000s indie rock"],
  ["A former ruler remembers when the world obeyed his command.", "Viva La Vida", "Coldplay • Spanish title"],
  ["A car and a new city represent escape from a difficult life.", "Fast Car", "Tracy Chapman • 1988"]
].map(([prompt, answer, hint]) => ({ prompt, answer, hint }));

const artistClues = [
  ["Beyoncé", ["Born and raised in Houston.", "First famous in a chart-topping girl group.", "Headlined the Renaissance World Tour."]],
  ["Ed Sheeran", ["Built an audience through UK independent releases.", "Often performs alone with a loop pedal.", "Album titles include mathematical symbols."]],
  ["Billie Eilish", ["Recorded early music at home with her brother.", "Won all four major Grammy categories in one night.", "Her debut asks where we go when we fall asleep."]],
  ["David Bowie", ["Born David Jones in Brixton.", "Created an alien rock-star persona.", "Released Heroes and Blackstar."]],
  ["Rihanna", ["Born in Barbados.", "Founded the Fenty businesses.", "Headlined Super Bowl LVII."]],
  ["Dolly Parton", ["Grew up in rural Tennessee.", "Wrote Jolene.", "Founded a programme that mails books to children."]]
].map(([answer, clues]) => ({ answer, clues }));

const passages = [
  ["A sharp-minded young woman reconsiders a wealthy man after pride, gossip, and a disastrous first proposal cloud her judgement.", "Pride and Prejudice", "Jane Austen"],
  ["A comfort-loving traveller joins a company seeking a stolen mountain home and discovers unexpected courage.", "The Hobbit", "J. R. R. Tolkien"],
  ["A mysterious millionaire fills summer nights with parties while pursuing an old dream across the water.", "The Great Gatsby", "F. Scott Fitzgerald"],
  ["A shy new bride enters a coastal estate where the memory of her husband’s first wife controls every room.", "Rebecca", "Daphne du Maurier"],
  ["A young heir arrives on a desert world where spice, prophecy, and betrayal reshape his future.", "Dune", "Frank Herbert"],
  ["Two childhood friends turn their love of games into a creative partnership shaped by ambition and old wounds.", "Tomorrow, and Tomorrow, and Tomorrow", "Gabrielle Zevin"],
  ["A teacher wakes alone aboard a spacecraft and must recover his memory before solving a threat to Earth.", "Project Hail Mary", "Andy Weir"],
  ["A reclusive screen legend chooses an unknown journalist to record the truth behind her marriages.", "The Seven Husbands of Evelyn Hugo", "Taylor Jenkins Reid"]
].map(([prompt, answer, hint]) => ({ prompt, answer, hint }));

const characters = [
  ["Sherlock Holmes", ["I notice details others discard.", "A doctor records my cases.", "I work from Baker Street."]],
  ["Jo March", ["I resist society’s planned role.", "Writing is my ambition.", "I am one of four Massachusetts sisters."]],
  ["Elizabeth Bennet", ["I trust my quick judgement too readily.", "I have four sisters.", "A letter changes how I see Mr Darcy."]],
  ["Dorian Gray", ["Beauty shields me from consequence.", "My choices mark something else.", "A hidden portrait ages in my place."]],
  ["Addie LaRue", ["I traded freedom for a devastating condition.", "Everyone forgets me when I leave.", "Centuries pass before someone remembers my name."]],
  ["Ryland Grace", ["I wake without knowing why I left Earth.", "Science helps me survive alone.", "A first-contact friendship changes my mission."]]
].map(([answer, clues]) => ({ answer, clues }));

const oddRounds = [
  ["Which one is not a mammal?", ["Dolphin", "Bat", "Penguin", "Otter"], "Penguin", "A penguin is a bird."],
  ["Which one does not use strings?", ["Violin", "Harp", "Trumpet", "Guitar"], "Trumpet", "A trumpet uses vibrating lips."],
  ["Which one is not a prime number?", ["13", "17", "21", "29"], "21", "21 divides by 3 and 7."],
  ["Which word is not a palindrome?", ["Level", "Rotor", "Civic", "River"], "River", "River reads differently backwards."],
  ["Which one is not a capital city?", ["Lisbon", "Sydney", "Tokyo", "Cairo"], "Sydney", "Canberra is Australia’s capital."],
  ["Which one is not a programming language?", ["Swift", "Python", "Ruby", "Quartz"], "Quartz", "Quartz is a mineral."]
].map(([prompt, choices, answer, explanation]) => ({ prompt, choices, answer, explanation }));

const patterns = [
  [["2", "6", "12", "20", "?"], ["28", "30", "32", "36"], "30", "Add 4, 6, 8, then 10."],
  [["A", "C", "F", "J", "?"], ["M", "N", "O", "P"], "O", "Move forward 2, 3, 4, then 5 letters."],
  [["1", "1", "2", "3", "5", "?"], ["7", "8", "9", "10"], "8", "Each number is the sum of the previous two."],
  [["81", "27", "9", "3", "?"], ["0", "1", "2", "6"], "1", "Each term is divided by 3."],
  [["3", "6", "11", "18", "?"], ["25", "27", "29", "31"], "27", "Add consecutive odd numbers."],
  [["⬆️", "➡️", "⬇️", "⬅️", "?"], ["⬆️", "➡️", "⬇️", "⬅️"], "⬆️", "The arrow rotates clockwise."]
].map(([sequence, choices, answer, explanation]) => ({ prompt: "Complete the sequence", sequence, choices, answer, explanation }));

const clueDrops = [
  ["Compass", ["I point without a finger.", "I use direction rather than distance.", "Travellers read my north-marked face."]],
  ["Shadow", ["I follow without moving alone.", "Light creates me.", "At noon I may be very short."]],
  ["Keyboard", ["I contain space but no room.", "My keys open no locks.", "Letters appear when I am pressed."]],
  ["Volcano", ["Pressure builds inside me.", "I can sleep for centuries.", "Rock leaves me as liquid fire."]],
  ["Telescope", ["I make the distant feel close.", "Lenses or mirrors do my work.", "Astronomers turn me to the night sky."]],
  ["Origami", ["I transform without glue.", "A flat square often begins me.", "Folds can make a paper crane."]]
].map(([answer, clues]) => ({ answer, clues }));

const links = [
  ["Mercury", ["A planet", "A metal", "A Roman messenger"]], ["Java", ["An island", "Coffee", "A programming language"]],
  ["Pitch", ["A sports field", "Musical frequency", "A sales presentation"]], ["Current", ["Flowing water", "Electricity", "Happening now"]],
  ["Spring", ["A season", "Coiled metal", "A source of water"]], ["Mouse", ["A small mammal", "A computer device", "A quiet person"]]
].map(([answer, clues]) => ({ answer, clues }));

const cipherPuzzles = [
  ["PUZZLE", "A problem designed to test ingenuity.", "Mind games"],
  ["PLANET", "A world orbiting a star.", "Space"],
  ["BRIDGE", "A structure that connects two sides.", "Things"],
  ["CIPHER", "A coded system that hides a message.", "Codes"],
  ["RHYTHM", "A repeated pattern of sound or movement.", "Music"],
  ["MOSAIC", "A picture assembled from many small pieces.", "Art"],
  ["VOYAGE", "A long journey, especially by sea or space.", "Travel"],
  ["FOSSIL", "Preserved evidence of ancient life.", "Science"],
  ["SUMMIT", "The highest point of a mountain.", "Geography"],
  ["NEBULA", "A vast cloud of gas and dust among the stars.", "Space"],
  ["RIDDLE", "A question phrased to require clever solving.", "Wordplay"],
  ["QUARTZ", "A hard crystal common in clocks and rocks.", "Minerals"]
].map(([answer, prompt, hint]) => ({ answer, prompt, hint }));

const PACKS = [
  { id: "movie", title: "Movie Dailies", subtitle: "Five games, one movie score", color: COLORS.movie, games: [
    { id: "movie-rank", title: "Box Office Blitz", short: "BOX", subtitle: "Rank five worldwide grosses", type: "rank", data: movieCatalog },
    { id: "movie-peek", title: "Poster Peek", short: "PEEK", subtitle: "Guess a hidden movie poster", type: "peek", data: moviePeeks },
    { id: "movie-order", title: "Release Run", short: "RUN", subtitle: "Put movie releases in order", type: "order", data: movieCatalog },
    { id: "movie-battle", title: "Box Office Bet", short: "BET", subtitle: "Pick the bigger worldwide gross", type: "battle", data: movieCatalog },
    { id: "movie-recall", title: "Box Office Recall", short: "RECALL", subtitle: "Find five hidden films", type: "recall", data: movieCatalog }
  ]},
  { id: "game", title: "Video Game Dailies", subtitle: "Five games, one gaming score", color: COLORS.game, games: [
    { id: "game-rank", title: "Rating Rank", short: "RANK", subtitle: "Order five reported ratings", type: "rank", data: gameCatalog },
    { id: "game-peek", title: "Cover Peek", short: "COVER", subtitle: "Guess a hidden game cover", type: "peek", data: gamePeeks },
    { id: "game-order", title: "Release Quest", short: "QUEST", subtitle: "Put game releases in order", type: "order", data: gameCatalog },
    { id: "game-battle", title: "Rating Battle", short: "BATTLE", subtitle: "Pick the higher-rated game", type: "battle", data: gameCatalog },
    { id: "game-recall", title: "Game Chart Recall", short: "RECALL", subtitle: "Find five hidden games", type: "recall", data: gameCatalog }
  ]},
  { id: "music", title: "Music Dailies", subtitle: "Albums, songs and artists", color: COLORS.music, games: [
    { id: "album-peek", title: "Album Cover Peek", short: "ALBUM", subtitle: "Name today’s hidden album", type: "peek", data: albums },
    { id: "lyric-line", title: "Lyric Line", short: "LYRICS", subtitle: "Find songs from paraphrased lyrics", type: "text", data: songClues },
    { id: "artist-facts", title: "Who’s the Artist?", short: "ARTIST", subtitle: "Identify artists from facts", type: "clues", data: artistClues }
  ]},
  { id: "general", title: "General Dailies", subtitle: "World and word challenges", color: COLORS.general, games: [
    { id: "world-window", title: "World Window", short: "WORLD", subtitle: "Guess a country from a photo", type: "peek", data: worldPhotos, roundImage: true },
    { id: "flag-finder", title: "Flag Finder", short: "FLAGS", subtitle: "Name four flags", type: "text", data: flags },
    { id: "triple-link", title: "Triple Link", short: "LINK", subtitle: "Find what three clues connect", type: "clues", data: links },
    { id: "cipher-six", title: "Cipher Six", short: "CIPHER", subtitle: "Crack a six-letter answer", type: "cipher", data: cipherPuzzles }
  ]},
  { id: "books", title: "Book Dailies", subtitle: "Stories, characters and shelves", color: COLORS.books, games: [
    { id: "passage-hunt", title: "Passage Hunt", short: "PASSAGE", subtitle: "Name books from paraphrased scenes", type: "text", data: passages },
    { id: "character-file", title: "Character File", short: "CHARACTER", subtitle: "Identify characters from case files", type: "clues", data: characters },
    { id: "shelf-run", title: "Shelf Run", short: "SHELF", subtitle: "Order books by publication", type: "order", data: [
      { label: "Frankenstein", value: 1818 }, { label: "Moby-Dick", value: 1851 }, { label: "1984", value: 1949 },
      { label: "Beloved", value: 1987 }, { label: "The Book Thief", value: 2005 }, { label: "Normal People", value: 2018 },
      { label: "The Invisible Life of Addie LaRue", value: 2020 }, { label: "Tomorrow, and Tomorrow, and Tomorrow", value: 2022 }
    ] }
  ]},
  { id: "fun", title: "Fun Dailies", subtitle: "Quick, unusual mind games", color: COLORS.fun, games: [
    { id: "odd-orbit", title: "Odd Orbit", short: "ODD", subtitle: "Spot what does not belong", type: "quiz", data: oddRounds },
    { id: "pattern-pulse", title: "Pattern Pulse", short: "PATTERN", subtitle: "Complete changing sequences", type: "quiz", data: patterns },
    { id: "clue-drop", title: "Clue Drop", short: "DROP", subtitle: "Catch the answer with fewer clues", type: "clues", data: clueDrops }
  ]}
];

const allGames = PACKS.flatMap(pack => pack.games.map(game => ({ ...game, pack })));
const main = document.querySelector("#main");
const dialog = document.querySelector("#game-dialog");
const gameContent = document.querySelector("#game-content");
let activeGame = null;
let deferredInstall = null;

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function calendarDayNumber(date = new Date()) { return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000); }
function hash(text) { let h = 2166136261; for (const char of text) { h ^= char.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function seeded(key) { let x = hash(key) || 1; return () => ((x = Math.imul(1664525, x) + 1013904223 >>> 0) / 4294967296); }
function shuffle(values, key) { const out = [...values], rand = seeded(key); for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; }
function esc(value) { return String(value).replace(/[&<>'"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[c])); }
function norm(value) { return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function isAnswer(value, answer) { return norm(value) === norm(answer); }

function loadState() {
  try { return JSON.parse(localStorage.getItem("daily-stack-web-v1")) || { days: {}, appearance: "auto" }; }
  catch { return { days: {}, appearance: "auto" }; }
}
let state = loadState();
function saveState() { localStorage.setItem("daily-stack-web-v1", JSON.stringify(state)); }
function dayRecord(key = localDateKey()) {
  let record = state.days[key];
  if (!record || (key === localDateKey() && record.puzzleVersion !== PUZZLE_VERSION)) {
    record = { scores: {}, reveals: {}, completedAt: null, puzzleVersion: PUZZLE_VERSION };
    state.days[key] = record;
    saveState();
  }
  record.scores ||= {};
  record.reveals ||= {};
  return record;
}
function todayScore() { return Object.values(dayRecord().scores).reduce((a, b) => a + b, 0); }
function difficulty() { return "Hard"; }
function packScore(pack) { return pack.games.reduce((sum, game) => sum + (dayRecord().scores[game.id] ?? 0), 0); }
function completedCount() { return Object.keys(dayRecord().scores).length; }
function streak() {
  let count = 0, cursor = new Date();
  if (!state.days[localDateKey(cursor)] || !Object.keys(state.days[localDateKey(cursor)].scores).length) cursor.setDate(cursor.getDate() - 1);
  while (state.days[localDateKey(cursor)] && Object.keys(state.days[localDateKey(cursor)].scores).length) { count++; cursor.setDate(cursor.getDate() - 1); }
  return count;
}
function bestScore() { return Math.max(0, ...Object.values(state.days).map(day => Object.values(day.scores || {}).reduce((a, b) => a + b, 0))); }
function nextMidnight() { const next = new Date(); next.setHours(24, 0, 0, 0); return next; }
function countdown() { const ms = Math.max(0, nextMidnight() - new Date()); const h = Math.floor(ms / 3600000); const m = Math.floor(ms % 3600000 / 60000); return `${h}h ${String(m).padStart(2, "0")}m`; }

function applyTheme() {
  const selected = state.appearance || "auto";
  const dark = selected === "dark" || (selected === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0b0c15" : "#f6f7fb";
  document.querySelector("#theme-toggle").textContent = selected === "auto" ? "◐" : selected === "dark" ? "☾" : "☀";
}
function cycleTheme() { const order = ["auto", "light", "dark"]; state.appearance = order[(order.indexOf(state.appearance || "auto") + 1) % order.length]; saveState(); applyTheme(); toast(`Appearance: ${state.appearance}`); }

function route() { return ["today", "stats", "settings"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "today"; }
function render() {
  document.querySelector("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(new Date());
  document.querySelectorAll("[data-tab]").forEach(link => link.classList.toggle("active", link.dataset.tab === route()));
  if (route() === "stats") renderStats(); else if (route() === "settings") renderSettings(); else renderToday();
  main.focus({ preventScroll: true });
}

function renderToday() {
  const score = todayScore(), number = 1 + Math.floor((new Date() - new Date(2026, 0, 1)) / 86400000);
  main.innerHTML = `
    <section class="hero" aria-labelledby="today-score-title">
      <div class="hero-top"><p id="today-score-title" class="eyebrow">Today’s total score</p><span class="pill">No. ${number}</span></div>
      <div class="score-line"><strong>${score}</strong><span>/ ${MAX_SCORE}</span></div>
      <div class="progress" role="progressbar" aria-label="Daily points" aria-valuemin="0" aria-valuemax="${MAX_SCORE}" aria-valuenow="${score}"><i style="width:${score / MAX_SCORE * 100}%"></i></div>
    </section>
    <section class="metrics" aria-label="Daily summary">
      <div class="metric"><strong>${streak()}</strong><span>Day streak</span></div>
      <div class="metric"><strong>${completedCount()}/23</strong><span>Finished</span></div>
      <div class="metric"><strong>${difficulty()}</strong><span>Difficulty</span></div>
    </section>
    ${PACKS.map(renderPack).join("")}
    <section class="panel" style="margin-top:28px"><h3>More stacks are coming</h3><p>New daily ideas can be requested from Settings. Next challenge refresh: <strong data-countdown>${countdown()}</strong>.</p></section>`;
  main.querySelectorAll("[data-game]").forEach(button => button.addEventListener("click", () => openGame(button.dataset.game)));
}
function renderPack(pack) {
  const done = pack.games.filter(game => game.id in dayRecord().scores).length;
  return `<section class="section" style="--accent:${pack.color}">
    <div class="section-heading"><div><h2>${esc(pack.title)}</h2><p>${esc(pack.subtitle)}</p></div><span class="pack-total">${packScore(pack)} / ${pack.games.length * 100} · ${done}/${pack.games.length}</span></div>
    <div class="game-list">${pack.games.map(game => {
      const score = dayRecord().scores[game.id];
      return `<button class="game-card" type="button" data-game="${game.id}" style="--accent:${pack.color}">
        <span class="game-icon">${ICONS[game.type]}</span><span class="game-copy"><strong>${esc(game.title)}</strong><span>${esc(game.subtitle)}</span></span>
        <span class="game-state">${score === undefined ? "Play ›" : `<b>✓</b>${score} pts`}</span></button>`;
    }).join("")}</div></section>`;
}

function renderStats() {
  const history = Object.entries(state.days).sort(([a], [b]) => b.localeCompare(a)).slice(0, 14);
  main.innerHTML = `<h1 class="page-title">Your Stats</h1>
    <section class="score-grid">
      <div class="score-tile"><span>Today</span><strong>${todayScore()}</strong></div>
      <div class="score-tile"><span>Best score</span><strong>${bestScore()}</strong></div>
      <div class="score-tile"><span>Current streak</span><strong>${streak()} days</strong></div>
      ${PACKS.map(pack => `<div class="score-tile" style="border-top:3px solid ${pack.color}"><span>${pack.title.replace(" Dailies", "")}</span><strong>${packScore(pack)}</strong></div>`).join("")}
    </section>
    <section class="panel" style="margin-top:20px"><h2>Recent days</h2>${history.length ? history.map(([date, day]) => {
      const total = Object.values(day.scores || {}).reduce((a,b)=>a+b,0); return `<div class="history-row"><span>${new Date(`${date}T12:00:00`).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}</span><strong>${total} pts · ${Object.keys(day.scores).length}/23</strong></div>`;
    }).join("") : `<p>Play your first daily to begin your history.</p>`}</section>`;
}

function mail(subject, body = "") { return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; }
function renderSettings() {
  main.innerHTML = `<h1 class="page-title">Settings</h1>
    <section class="panel"><h2>Appearance</h2><div class="setting-row"><span>Theme</span><select id="appearance"><option value="auto">Auto</option><option value="light">Day</option><option value="dark">Night</option></select></div></section>
    <section class="panel"><h2>Install Daily Stack</h2><p>Add the web app to your Home Screen for a full-screen app experience and offline access.</p><div class="button-row"><button id="install-app" class="primary-button" type="button">Install app</button></div></section>
    <section class="panel"><h2>Daily refresh</h2><div class="setting-row"><span>New dailies in</span><strong data-countdown>${countdown()}</strong></div><div class="setting-row"><span>Next refresh</span><strong>${nextMidnight().toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}</strong></div><p>Everyone gets the same challenge for their local calendar day. Each game rotates through every available puzzle before using one again. Progress stays in this browser.</p></section>
    <section class="panel"><h2>Support & Contact</h2><p>Email <strong>${SUPPORT_EMAIL}</strong>. Your mail app opens a draft; nothing sends automatically.</p><div class="support-links">
      <a href="${mail("Daily Stack Web bug report", `Page or game:\nWhat happened:\nSteps to reproduce:\nBrowser: ${navigator.userAgent}`)}">🐞 Report a bug</a>
      <a href="${mail("Daily Stack feature suggestion", "My idea:\n\nWhy it would be fun:")}">💡 Suggest a game or feature</a>
      <a href="${mail("Daily Stack content correction", "Puzzle date:\nGame:\nWhat appears incorrect:\nSuggested correction:")}">⚠️ Report a content issue</a>
      <a href="${mail("Daily Stack advertising enquiry", "Name:\nCompany:\nWebsite:\nCampaign idea:\nPreferred dates:\nBudget range (optional):")}">📣 Advertising or partnership</a>
    </div></section>
    <section class="panel"><h2>Privacy</h2><p>No account is required. Scores, streaks and preferences are saved only in this browser. Remote image hosts receive ordinary network request information when artwork loads.</p></section>
    <section class="panel"><h2>Local data</h2><p>Erasing removes every web score and streak on this device.</p><div class="button-row"><button id="reset-data" class="secondary-button danger-button" type="button">Erase local history</button></div></section>`;
  const appearance = document.querySelector("#appearance"); appearance.value = state.appearance || "auto";
  appearance.addEventListener("change", () => { state.appearance = appearance.value; saveState(); applyTheme(); });
  document.querySelector("#install-app").addEventListener("click", installApp);
  document.querySelector("#reset-data").addEventListener("click", () => { if (confirm("Erase all Daily Stack web scores and streaks on this device?")) { state.days = {}; saveState(); render(); toast("Local history erased"); } });
}

function gameShell(game, inner, meta = "") {
  return `<div style="--accent:${game.pack.color}"><div class="game-intro"><div class="game-badge">${ICONS[game.type]}</div><h1>${esc(game.title)}</h1><p>${esc(game.subtitle)}. Today is <strong>${difficulty()}</strong>.</p></div>${meta}${inner}</div>`;
}
function openGame(id) {
  activeGame = allGames.find(game => game.id === id);
  if (!activeGame) return;
  document.querySelector("#game-short-title").textContent = activeGame.short;
  document.querySelector("#give-up").hidden = activeGame.id in dayRecord().scores;
  dialog.showModal(); document.body.style.overflow = "hidden";
  if (activeGame.id in dayRecord().scores) renderCompleted(activeGame, dayRecord().scores[activeGame.id]); else startGame(activeGame);
}
function closeGame() { dialog.close(); document.body.style.overflow = ""; activeGame = null; render(); }
function startGame(game) {
  const renderers = { rank: renderRank, order: renderOrder, battle: renderBattle, peek: renderPeek, quiz: renderQuiz, text: renderTextRounds, clues: renderClues, recall: renderRecall, cipher: renderCipher };
  renderers[game.type](game);
}
function revealForGame(game) {
  if (game.type === "rank" || game.type === "order") {
    const ascending = game.type === "order";
    const items = dailySlice(game.data, game.type === "rank" ? 5 : 4, game, "items")
      .sort((a, b) => ascending ? a.value - b.value : b.value - a.value);
    return { heading: `Correct order — ${ascending ? "earliest to latest" : "highest to lowest"}`, items: items.map(item => item.label) };
  }
  if (game.type === "battle") {
    const pool = dailySlice(game.data, 8, game, "battle"), items = [];
    for (let index = 0; index < pool.length; index += 2) {
      const first = pool[index], second = pool[index + 1];
      if (!second) continue;
      const winner = first.value >= second.value ? first : second;
      items.push(`${winner.label} (${winner.value}) beat ${winner === first ? second.label : first.label} (${winner === first ? second.value : first.value})`);
    }
    return { heading: "Higher choices", items };
  }
  if (game.type === "peek") return { heading: "Correct answer", items: [dailyPick(game.data, game, "peek").answer] };
  if (game.type === "quiz") return { heading: "Round answers", items: dailySlice(game.data, 4, game, "rounds").map(item => item.answer) };
  if (game.type === "text") return { heading: "Round answers", items: dailySlice(game.data, 4, game, "text").map(item => item.answer) };
  if (game.type === "clues") return { heading: "Round answers", items: dailySlice(game.data, 4, game, "clues").map(item => item.answer) };
  if (game.type === "recall") return { heading: "Mystery five", items: dailySlice(game.data, 5, game, "recall").map(item => item.label) };
  if (game.type === "cipher") return { heading: "Correct answer", items: [dailyPick(game.data, game, "cipher").answer] };
  return { heading: "Answer", items: [] };
}
function giveUpGame(game) {
  const record = dayRecord();
  record.reveals[game.id] = revealForGame(game);
  saveState();
  finishGame(game, 0);
}
function finishGame(game, score) {
  score = Math.max(0, Math.min(100, Math.round(score)));
  if (!(game.id in dayRecord().scores)) { dayRecord().scores[game.id] = score; dayRecord().completedAt = new Date().toISOString(); saveState(); }
  document.querySelector("#give-up").hidden = true;
  renderCompleted(game, score);
}
function renderCompleted(game, score) {
  const reveal = dayRecord().reveals[game.id];
  const revealMarkup = reveal ? `<section class="answer-reveal"><p class="eyebrow">Given up — answers revealed</p><h2>${esc(reveal.heading)}</h2><ol>${reveal.items.map(item => `<li>${esc(item)}</li>`).join("")}</ol></section>` : "";
  gameContent.innerHTML = gameShell(game, `<section class="complete-card"><p class="eyebrow">Daily complete</p><strong class="big-score">${score}</strong><p>points out of 100</p>${revealMarkup}<div class="button-row"><button class="primary-button share-result" type="button">Share result</button><button class="secondary-button" type="button" data-close>Back to today</button></div></section>`);
  gameContent.querySelector(".share-result").addEventListener("click", () => shareResult(game, score));
  gameContent.querySelector("[data-close]").addEventListener("click", closeGame);
}

function rotationItem(data, position, game, suffix = "") {
  if (!data.length) return undefined;
  const order = shuffle(data, `${game.id}-${suffix}-${PUZZLE_VERSION}`);
  const index = ((position % data.length) + data.length) % data.length;
  return order[index];
}
function dailySlice(data, count, game, suffix = "", date = new Date()) {
  const take = Math.min(count, data.length);
  const start = calendarDayNumber(date) * take;
  return Array.from({ length: take }, (_, index) => rotationItem(data, start + index, game, suffix));
}
function dailyPick(data, game, suffix = "", date = new Date()) { return dailySlice(data, 1, game, suffix, date)[0]; }
function move(items, from, delta) { const to = from + delta; if (to < 0 || to >= items.length) return; [items[from], items[to]] = [items[to], items[from]]; }
function renderRank(game) { renderOrdering(game, false); }
function renderOrder(game) { renderOrdering(game, true); }
function renderOrdering(game, ascending) {
  let items = dailySlice(game.data, game.type === "rank" ? 5 : 4, game, "items");
  items = shuffle(items, `${localDateKey()}-${game.id}-start`);
  const direction = ascending ? "earliest to latest" : "highest to lowest";
  const draw = () => {
    gameContent.innerHTML = gameShell(game, `<section class="prompt-card"><h2>Arrange ${direction}</h2><p class="hint">Use the arrows, then lock your order.</p><div class="rank-list">${items.map((item, index) => `<div class="rank-item"><span class="rank-number">${index + 1}</span><strong>${esc(item.label)}</strong><span class="rank-controls"><button type="button" data-up="${index}" aria-label="Move ${esc(item.label)} up">↑</button><button type="button" data-down="${index}" aria-label="Move ${esc(item.label)} down">↓</button></span></div>`).join("")}</div><button class="primary-button" style="width:100%;margin-top:15px" type="button" data-submit>Lock order</button></section>`);
    gameContent.querySelectorAll("[data-up]").forEach(button => button.onclick = () => { move(items, +button.dataset.up, -1); draw(); });
    gameContent.querySelectorAll("[data-down]").forEach(button => button.onclick = () => { move(items, +button.dataset.down, 1); draw(); });
    gameContent.querySelector("[data-submit]").onclick = () => { const correct = [...items].sort((a,b) => ascending ? a.value - b.value : b.value - a.value); const each = 100 / items.length; finishGame(game, items.reduce((score, item, i) => score + (item.label === correct[i].label ? each : 0), 0)); };
  }; draw();
}

function renderBattle(game) {
  const pool = dailySlice(game.data, 8, game, "battle"), pairs = [];
  for (let i = 0; i < 8; i += 2) if (pool[i+1]) pairs.push([pool[i], pool[i+1]]);
  let round = 0, correct = 0;
  const draw = feedback => {
    if (round >= pairs.length) return finishGame(game, correct * 25);
    const [a,b] = pairs[round];
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${round+1}/${pairs.length}</strong><span>Round</span></div><div><strong>${correct}</strong><span>Correct</span></div><div><strong>${correct*25}</strong><span>Points</span></div></div><section class="prompt-card"><h2>Which is higher?</h2><div class="choices"><button class="choice-button" data-pick="0">${esc(a.label)}</button><button class="choice-button" data-pick="1">${esc(b.label)}</button></div><p class="feedback">${feedback || "Choose carefully—values appear after your pick."}</p></section>`);
    gameContent.querySelectorAll("[data-pick]").forEach(button => button.onclick = () => { const chosen = +button.dataset.pick ? b : a; const best = a.value >= b.value ? a : b; if (chosen.label === best.label) correct++; const note = `${chosen.label === best.label ? "Correct" : "Not quite"}. ${a.label}: ${a.value} · ${b.label}: ${b.value}`; round++; setTimeout(() => draw(note), 260); });
  }; draw();
}

function renderPeek(game) {
  const puzzle = dailyPick(game.data, game, "peek"), level = difficulty(), initial = level === "Easy" ? 15 : level === "Tricky" ? 9 : 6;
  let revealed = initial, score = 100, attempts = 0, hintShown = false;
  const tileOrder = shuffle([...Array(81).keys()], `${localDateKey()}-${game.id}-tiles`);
  const suggestions = [...new Set([...game.data.map(x => x.answer), ...moviePeeks.map(x=>x.answer), ...gamePeeks.map(x=>x.answer), ...albums.map(x=>x.answer)])].sort();
  const draw = feedback => {
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${revealed}/81</strong><span>Visible</span></div><div><strong>${attempts}</strong><span>Guesses</span></div><div><strong>${score}</strong><span>Points</span></div></div><section class="prompt-card"><span class="round-status">9 × 9 reveal</span><div class="peek-board" style="${game.roundImage ? "aspect-ratio:1/1;border-radius:50%;" : ""}"><img src="${esc(puzzle.image)}" alt="Partially hidden ${game.title.toLowerCase()} artwork"><div class="peek-grid">${tileOrder.map(rank => `<i class="peek-tile ${rank < revealed ? "open" : ""}"></i>`).join("")}</div></div><form class="answer-form"><input list="peek-options" autocomplete="off" placeholder="Type your answer" aria-label="Your answer"><datalist id="peek-options">${suggestions.map(x=>`<option value="${esc(x)}">`).join("")}</datalist><button class="primary-button" type="submit">Guess</button></form><div class="button-row"><button class="secondary-button" type="button" data-reveal>Reveal more −5</button><button class="secondary-button" type="button" data-hint>${hintShown ? "Hint shown" : "Written hint −10"}</button></div>${hintShown ? `<p class="hint">💡 ${esc(puzzle.hint)}</p>` : ""}<p class="feedback ${feedback?.good ? "good" : feedback ? "bad" : ""}">${feedback?.text || "Every valid typed guess can be submitted—the suggestions only help spelling."}</p></section>`);
    const form = gameContent.querySelector("form"); form.onsubmit = event => { event.preventDefault(); const value = form.querySelector("input").value; if (!value.trim()) return; attempts++; if (isAnswer(value, puzzle.answer)) finishGame(game, score); else { score = Math.max(10, score - 10); draw({ text: `“${value}” is not today’s answer.`, good:false }); } };
    const artwork = gameContent.querySelector(".peek-board img");
    const handleArtworkError = () => {
      gameContent.querySelector(".peek-board").classList.add("image-error");
      if (!hintShown) {
        hintShown = true;
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = `💡 ${puzzle.hint}`;
        gameContent.querySelector(".button-row").after(hint);
      }
    };
    artwork.addEventListener("error", handleArtworkError, { once: true });
    if (artwork.complete && artwork.naturalWidth === 0) handleArtworkError();
    gameContent.querySelector("[data-reveal]").onclick = () => { revealed = Math.min(81, revealed + 9); score = Math.max(10, score - 5); draw(); };
    gameContent.querySelector("[data-hint]").onclick = () => { if (!hintShown) { hintShown = true; score = Math.max(10, score - 10); draw(); } };
  }; draw();
}

function renderQuiz(game) {
  const rounds = dailySlice(game.data, 4, game, "rounds"); let round = 0, correct = 0;
  const draw = () => {
    if (round >= rounds.length) return finishGame(game, correct * 25);
    const item = rounds[round], choices = shuffle(item.choices, `${localDateKey()}-${game.id}-${round}`);
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${round+1}/4</strong><span>Round</span></div><div><strong>${correct}</strong><span>Correct</span></div><div><strong>${correct*25}</strong><span>Points</span></div></div><section class="prompt-card"><h2>${esc(item.prompt)}</h2>${item.sequence ? `<div class="sequence">${item.sequence.map(x=>`<span>${esc(x)}</span>`).join("")}</div>` : ""}<div class="choices">${choices.map(choice=>`<button class="choice-button" type="button" data-choice="${esc(choice)}">${esc(choice)}</button>`).join("")}</div><p class="feedback"></p></section>`);
    gameContent.querySelectorAll("[data-choice]").forEach(button => button.onclick = () => { const good = button.dataset.choice === item.answer; if (good) correct++; button.classList.add(good ? "correct" : "wrong"); const feedback = gameContent.querySelector(".feedback"); feedback.className = `feedback ${good ? "good" : "bad"}`; feedback.textContent = `${good ? "Correct" : `Answer: ${item.answer}`}. ${item.explanation}`; gameContent.querySelectorAll("[data-choice]").forEach(x=>x.disabled=true); setTimeout(() => { round++; draw(); }, 900); });
  }; draw();
}

function renderTextRounds(game) {
  const rounds = dailySlice(game.data, 4, game, "text"); let round = 0, points = 0, hint = false, misses = 0;
  const suggestions = [...new Set(game.data.map(x=>x.answer))].sort();
  const draw = feedback => {
    if (round >= rounds.length) return finishGame(game, points);
    const item = rounds[round];
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${round+1}/4</strong><span>Round</span></div><div><strong>${misses}</strong><span>Misses</span></div><div><strong>${points}</strong><span>Points</span></div></div><section class="prompt-card"><h2>${game.id === "flag-finder" ? item.prompt : "Today’s clue"}</h2>${game.id !== "flag-finder" ? `<blockquote>${esc(item.prompt)}</blockquote>` : ""}<form class="answer-form"><input list="text-options" autocomplete="off" placeholder="Type your answer"><datalist id="text-options">${suggestions.map(x=>`<option value="${esc(x)}">`).join("")}</datalist><button class="primary-button" type="submit">Guess</button></form><div class="button-row"><button class="secondary-button" type="button" data-hint>${hint ? "Hint shown" : "Reveal hint −5"}</button><button class="secondary-button" type="button" data-skip>Skip round</button></div>${hint ? `<p class="hint">💡 ${esc(item.hint)}</p>` : ""}<p class="feedback ${feedback?.good ? "good" : feedback ? "bad" : ""}">${feedback?.text || "Suggestions help spelling, but you can submit any answer."}</p></section>`);
    gameContent.querySelector("form").onsubmit = event => { event.preventDefault(); const input = event.currentTarget.querySelector("input"), value = input.value; if (!value.trim()) return; if (isAnswer(value, item.answer)) { points += Math.max(10, 25 - (hint ? 5 : 0) - misses * 2); round++; hint=false; misses=0; draw({text:"Correct!",good:true}); } else { misses++; draw({text:`“${value}” is not this answer.`,good:false}); } };
    gameContent.querySelector("[data-hint]").onclick = () => { hint = true; draw(); };
    gameContent.querySelector("[data-skip]").onclick = () => { round++; hint=false; misses=0; draw(); };
  }; draw();
}

function renderClues(game) {
  const rounds = dailySlice(game.data, 4, game, "clues"); let round=0, points=0, shown=1, misses=0;
  const suggestions = [...new Set(game.data.map(x=>x.answer))].sort();
  const draw = feedback => {
    if (round >= rounds.length) return finishGame(game, points);
    const item = rounds[round];
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${round+1}/4</strong><span>Round</span></div><div><strong>${shown}/3</strong><span>Clues</span></div><div><strong>${points}</strong><span>Points</span></div></div><section class="prompt-card"><h2>Who or what am I?</h2><div class="choices">${item.clues.slice(0,shown).map((clue,i)=>`<div class="choice-button">${i+1}. ${esc(clue)}</div>`).join("")}</div><form class="answer-form"><input list="clue-options" autocomplete="off" placeholder="Type your answer"><datalist id="clue-options">${suggestions.map(x=>`<option value="${esc(x)}">`).join("")}</datalist><button class="primary-button" type="submit">Guess</button></form><div class="button-row"><button class="secondary-button" type="button" data-more ${shown>=3?"disabled":""}>Another clue −5</button><button class="secondary-button" type="button" data-skip>Skip</button></div><p class="feedback ${feedback?.good?"good":feedback?"bad":""}">${feedback?.text || "Solve from fewer clues for more points."}</p></section>`);
    gameContent.querySelector("form").onsubmit = event => { event.preventDefault(); const value=event.currentTarget.querySelector("input").value; if(!value.trim())return; if(isAnswer(value,item.answer)){ points += Math.max(10,30-(shown-1)*5-misses*3); round++; shown=1; misses=0; draw({text:"Correct!",good:true}); } else { misses++; draw({text:`“${value}” is not this answer.`,good:false}); } };
    gameContent.querySelector("[data-more]").onclick = () => { shown=Math.min(3,shown+1); draw(); };
    gameContent.querySelector("[data-skip]").onclick = () => { round++;shown=1;misses=0;draw(); };
  }; draw();
}

function renderRecall(game) {
  const targets = dailySlice(game.data, 5, game, "recall"); const found = new Set(); let misses=0, penalty=0, hintIndex=0;
  const draw = feedback => {
    if (found.size === 5 || misses >= 7) return finishGame(game, found.size*20-misses*5-penalty);
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${found.size}/5</strong><span>Found</span></div><div><strong>${7-misses}</strong><span>Misses left</span></div><div><strong>${Math.max(0,found.size*20-misses*5-penalty)}</strong><span>Points</span></div></div><section class="prompt-card"><h2>Today’s mystery five</h2><p>Search the full catalogue. Suggestions include distractors, so they never expose the five answers.</p><form class="answer-form"><input list="recall-options" autocomplete="off" placeholder="Search a title"><datalist id="recall-options">${game.data.map(x=>`<option value="${esc(x.label)}">`).join("")}</datalist><button class="primary-button" type="submit">Guess</button></form><div class="button-row"><button class="secondary-button" type="button" data-hint>Reveal a hint −5</button></div><p class="feedback ${feedback?.good?"good":feedback?"bad":""}">${feedback?.text || "Seven misses end the game."}</p><div class="recall-list">${targets.map((item,index)=>`<div class="recall-item ${found.has(item.label)?"found":""}"><b>${index+1}</b><span>${found.has(item.label)?esc(item.label):"???"}${index<hintIndex&&!found.has(item.label)?`<small style="display:block;color:var(--orange)">${esc(item.hint)}</small>`:""}</span><strong>${found.has(item.label)?"✓":""}</strong></div>`).join("")}</div></section>`);
    gameContent.querySelector("form").onsubmit = event => { event.preventDefault(); const value=event.currentTarget.querySelector("input").value; if(!value.trim())return; const target=targets.find(x=>isAnswer(value,x.label)); if(target&&!found.has(target.label)){found.add(target.label);draw({text:`Correct — ${target.label}!`,good:true});}else{misses++;draw({text:`“${value}” is not a new member of today’s five.`,good:false});} };
    gameContent.querySelector("[data-hint]").onclick=()=>{if(hintIndex<5){hintIndex++;penalty+=5;draw();}};
  }; draw();
}

function renderCipher(game) {
  const item = dailyPick(game.data, game, "cipher");
  let attempts = 0, hints = 0;
  const draw = feedback => {
    if (attempts >= 5) return finishGame(game, 0);
    gameContent.innerHTML = gameShell(game, `<div class="game-meta"><div><strong>${attempts}/5</strong><span>Checks</span></div><div><strong>${hints}</strong><span>Hints</span></div><div><strong>${Math.max(0,100-attempts*15-hints*10)}</strong><span>Available</span></div></div><section class="prompt-card"><span class="round-status">Six letters · Hard</span><h2>${esc(item.prompt)}</h2><div class="sequence" aria-label="${hints} of 6 letters revealed">${[0,1,2,3,4,5].map((_,i)=>`<span>${hints>i?esc(item.answer[i]):"•"}</span>`).join("")}</div><form class="answer-form"><input maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" aria-label="Six-letter answer" placeholder="Enter six letters"><button class="primary-button" type="submit">Check</button></form><div class="button-row"><button class="secondary-button" type="button" data-hint ${hints >= 6 ? "disabled" : ""}>Reveal next letter −10</button></div><p class="hint">Category: ${esc(item.hint)}</p><p class="feedback ${feedback ? "bad" : ""}">${feedback || "Five checks. Uppercase or lowercase both work."}</p></section>`);
    const input = gameContent.querySelector("input");
    gameContent.querySelector("form").onsubmit = event => {
      event.preventDefault();
      const value = input.value.trim();
      const letters = norm(value).replace(/\s/g, "");
      if (letters.length !== 6) return draw("Enter exactly six letters before checking.");
      attempts++;
      if (isAnswer(letters, item.answer)) finishGame(game, Math.max(10, 100 - (attempts - 1) * 15 - hints * 10));
      else draw(`“${value}” does not unlock it.`);
    };
    gameContent.querySelector("[data-hint]").onclick = () => { hints = Math.min(6, hints + 1); draw(); };
    input.focus({ preventScroll: true });
  };
  draw();
}

async function shareResult(game, score) {
  const text=`Daily Stack ${localDateKey()}\n${game.title}: ${score}/100\nTotal: ${todayScore()}/${MAX_SCORE}\n${"🟩".repeat(Math.ceil(score/20))}${"⬛".repeat(5-Math.ceil(score/20))}\n\nCan you beat my stack?`;
  try { if(navigator.share) await navigator.share({title:"Daily Stack",text,url:location.origin+location.pathname}); else { await navigator.clipboard.writeText(`${text}\n${location.href}`); toast("Result copied"); } } catch {}
}
function toast(message) { const el=document.querySelector("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2200); }
async function installApp(){ if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;}else if(/iphone|ipad/i.test(navigator.userAgent))alert("On iPhone: tap Share in Safari, then choose ‘Add to Home Screen’.");else alert("Use your browser menu and choose ‘Install Daily Stack’ or ‘Add to Home screen’."); }

document.querySelector("#theme-toggle").addEventListener("click",cycleTheme);
document.querySelector("#close-game").addEventListener("click",closeGame);
document.querySelector("#give-up").addEventListener("click",()=>{if(activeGame&&confirm(`Give up ${activeGame.title}? This records 0 points and reveals today’s answer.`))giveUpGame(activeGame);});
dialog.addEventListener("cancel",event=>{event.preventDefault();closeGame();});
window.addEventListener("hashchange",render);
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstall=event;});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{if(state.appearance==="auto")applyTheme();});
setInterval(()=>{document.querySelectorAll("[data-countdown]").forEach(el=>el.textContent=countdown());if(document.body.dataset.day!==localDateKey()){document.body.dataset.day=localDateKey();render();}},60000);
if ("serviceWorker" in navigator) {
  const hadServiceWorkerController = Boolean(navigator.serviceWorker.controller);
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("service-worker.js");
      registration.update();
      setTimeout(() => sessionStorage.removeItem("daily-stack-update-reloaded"), 10000);
    } catch {
      // The app still works online when private browsing blocks service workers.
    }
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadServiceWorkerController || sessionStorage.getItem("daily-stack-update-reloaded")) return;
    sessionStorage.setItem("daily-stack-update-reloaded", "1");
    location.reload();
  });
}

document.body.dataset.day=localDateKey();applyTheme();render();
setTimeout(()=>{document.querySelector("#app").hidden=false;requestAnimationFrame(()=>document.querySelector("#loading").classList.add("done"));},650);
