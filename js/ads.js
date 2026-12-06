// Advertising. Two labelled slots: the home feed, and the results screen after a game.
// Ads never cover a game, never interrupt a round and never change a score.
import { CONFIG } from "./config.js";
import { esc } from "./util.js";

let scriptAdded = false;
const enabled = () => Boolean(CONFIG.ads.adsenseClient);

function addScript() {
  if (scriptAdded) return; scriptAdded = true;
  const s = document.createElement("script");
  s.async = true; s.crossOrigin = "anonymous";
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CONFIG.ads.adsenseClient)}`;
  document.head.append(s);
}

export function adSlot(kind) {
  if (!enabled() && !CONFIG.ads.houseAds) return "";
  return `<aside class="ad ad-${kind}" data-ad="${kind}" aria-label="Advertisement"></aside>`;
}

export function fillAds(root = document) {
  root.querySelectorAll("[data-ad]:not([data-filled])").forEach(box => {
    box.dataset.filled = "1";
    const slot = CONFIG.ads.slots[box.dataset.ad];
    if (enabled() && slot) {
      addScript();
      box.innerHTML = `<span class="ad-label">Advertisement</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CONFIG.ads.adsenseClient)}" data-ad-slot="${esc(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { box.remove(); }
    } else if (CONFIG.ads.houseAds) {
      const subject = encodeURIComponent("Sponsoring Daily Stack");
      const body = encodeURIComponent("Business name:\nWebsite:\nDates you'd like:\nWhat you'd like to promote:\n");
      box.classList.add("house");
      box.innerHTML = `<span class="ad-label">Your brand here</span><strong>Sponsor a Daily Stack</strong><p>Put your name in front of puzzle players every morning — one day, a week or a month.</p><a class="btn small" href="mailto:${esc(CONFIG.supportEmail)}?subject=${subject}&body=${body}">Get in touch</a>`;
    } else box.remove();
  });
}

export function sponsorFor(day) {
  return CONFIG.sponsors.find(s => s.from <= day && day <= s.to) || null;
}
