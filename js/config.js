// Owner settings. Everything here is optional — the game works with it all blank.
// See README.md for step-by-step setup of each part.
export const CONFIG = {
  siteUrl: "https://kaylumcassidyfc.github.io/daily-stack-web/",
  supportEmail: "dailystackgame@gmail.com",

  // A "buy me a coffee" style link (Ko-fi, Buy Me a Coffee, Stripe payment link…). Hidden when blank.
  tipUrl: "",

  // Google AdSense. Paste your publisher ID (ca-pub-…) and the ad unit slot IDs you create.
  // While adsenseClient is blank, the slots show a small "advertise here" card instead.
  ads: {
    adsenseClient: "",
    slots: { feed: "", result: "" },
    houseAds: true
  },

  // Direct sponsorships you sell yourself. Shown on the home screen on matching dates.
  // { from: "2026-12-08", to: "2026-12-14", name: "Cafe Name", line: "Fresh coffee on Main St", url: "https://…" }
  sponsors: [],

  // Live leagues (optional). Create a free Supabase project, run setup/leagues.sql,
  // then paste the Project URL and the publishable (anon) key here.
  // Blank = leagues still work, with scores carried inside shared links.
  live: { supabaseUrl: "", supabaseKey: "" }
};
