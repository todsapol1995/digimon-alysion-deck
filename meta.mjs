// Tournament deck lists from digimonmeta.com (paper TCG) → data/metadecks.json
// Only formats up to "latest Alysion booster + META_AHEAD packs" are kept (Alysion BD-0N = paper BT N),
// so the file grows by itself when the game adds a new pack.
import { writeFile, readFile } from "node:fs/promises";
import path from "node:path";

const LIST_URL = "https://digimonmeta.com/deck-list/";
export const META_AHEAD = 3;      // keep decks up to this many packs ahead of the game
const MAX_AGE = 20 * 3600 * 1000; // sync once a day (a little less, so the hourly run never drifts past a day)
const FORMAT = 2;                 // bump when the saved deck fields change, so old files are re-fetched
const UA = { "User-Agent": "Mozilla/5.0 (local deck analyzer)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getText(url) {
  const res = await fetch(url, { headers: UA, redirect: "follow" });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}
const decodeHtml = (s) => s.replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&#8217;/g, "’");
const btNums = (s) => [...String(s).matchAll(/bt-?(\d+)/gi)].map((m) => +m[1]);
const COLOR = { RED: "Red", BLUE: "Blue", YELLOW: "Yellow", GREEN: "Green", BLACK: "Black", VIOLET: "Purple", PURPLE: "Purple", WHITE: "White" };

function toIso(d) { // "11/20/2021" → "2021-11-20"
  const m = String(d || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}
function placeNum(p) { const m = String(p || "").match(/^(\d+)/); return m ? +m[1] : null; }

// One deck-list page → decks. Every deck row links to deckinfo2?dn=…&date=…&dg=4nBT1-001a2nBT1-002…
function parsePage(html, page) {
  const decks = [];
  for (const m of html.matchAll(/href='deckinfo2\?([^']+)'>([\s\S]*?)<\/a>/g)) {
    const q = new URLSearchParams(decodeHtml(m[1]));
    const cards = {};
    for (const c of (q.get("dg") || "").matchAll(/(\d+)n([A-Z0-9]+-\d+)/g)) cards[c[2]] = (cards[c[2]] || 0) + +c[1];
    if (!Object.keys(cards).length) continue;
    const colors = [...new Set([...m[2].matchAll(/uploads\/[^"']*\/([A-Z]+)\d*\.png/g)].map((x) => COLOR[x[1]]).filter(Boolean))];
    decks.push({
      name: (q.get("dn") || "").trim(), date: toIso(q.get("date")), country: q.get("cn") || "", player: q.get("au") || "",
      place: q.get("pl") || "", placeNum: placeNum(q.get("pl")), tournament: q.get("tn") || "", colors, cards, page,
      q: q.toString(), // query string of the deck's own page: https://digimonmeta.com/deck-list/deckinfo2/?<q>
    });
  }
  return decks;
}

// Card names + images for cards the game doesn't have yet (used by the "พรีวิวซองถัดไป" tab).
// digimonmeta set pages list every card as <img src=".../BT5-010_C.jpg" alt="Greymon (BT5-010) - TCG Card">.
const CARDS_URL = "https://digimonmeta.com/cards-2/";
const setOf = (id) => id.split("-")[0];                          // "BT5-010" → "BT5"
function slugSet(url) {                                          // ".../bt-05-cards-battle…" → "BT5", ".../st-9-cards…" → "ST9"
  const slug = url.split("/").filter(Boolean).pop();
  if (/^promo/.test(slug)) return "P";
  const m = slug.match(/^(bt|st|ex)-?0*(\d+)/i);
  return m ? m[1].toUpperCase() + m[2] : null;
}
export function parseCardPage(html) {
  const out = {};
  for (const m of html.matchAll(/<img[^>]*?src="([^"]+)"[^>]*?alt="([^"]*?)\s*\(([A-Z0-9]+-\d+)\)[^"]*"/g)) {
    const [, img, name, id] = m;
    const src = img.replace(/\?.*$/, "");
    // Prefer the plain "<id>.jpg" (normal art); otherwise keep the first image found
    if (out[id] && !src.endsWith(`/${id}.jpg`)) continue;
    out[id] = { name: decodeHtml(name).trim(), img: src };
  }
  return out;
}
async function syncMetaCards(dataDir, decks, cards, log) {
  const file = path.join(dataDir, "metacards.json");
  const need = new Set(decks.flatMap((d) => Object.keys(d.cards)).filter((id) => !cards[id]));
  const sets = new Set([...need].map(setOf));
  const index = await getText(CARDS_URL);
  const urls = [...new Set([...index.matchAll(/href="(https:\/\/digimonmeta\.com\/[^"#?]+)"/g)].map((m) => m[1]))]
    .filter((u) => sets.has(slugSet(u)));
  const found = {};
  for (const url of urls) {
    try { Object.assign(found, parseCardPage(await getText(url))); } catch (e) { log(`  cards ${url}: ${e.message}`); }
    await sleep(300);
  }
  const out = {};
  for (const id of need) if (found[id]) out[id] = found[id];
  await writeFile(file, JSON.stringify({ fetchedAt: Date.now(), cards: out }));
  log(`  card names: ${Object.keys(out).length}/${need.size} not-in-game cards (${urls.length} set pages)`);
}

// Newest pack the game has released: data/game.json latestBD, plus any pack in "releases" whose date (Thai time) has come.
// alysioncards lists a pack before the game releases it, so the card list alone can't tell.
export async function releasedBD(dataDir) {
  let g;
  try { g = JSON.parse(await readFile(path.join(dataDir, "game.json"), "utf8")); } catch { return Infinity; }
  const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); // Asia/Bangkok date
  let n = +g.latestBD || 0;
  for (const [bd, date] of Object.entries(g.releases || {})) if (String(date) <= today) n = Math.max(n, +bd);
  return n || Infinity;
}

// cards = cards.json object (already synced). Returns a summary, or null when the existing file is still fresh.
export async function syncMeta(dataDir, cards, log = console.log, { force = false } = {}) {
  const file = path.join(dataDir, "metadecks.json");
  // Newest pack in the card list, capped by data/game.json (alysioncards can list a pack before the game releases it)
  const cap = await releasedBD(dataDir);
  const latestBD = Math.min(cap, Math.max(0, ...Object.values(cards).map((c) => +(String(c.pack || "").match(/^BD-0*(\d+)$/)?.[1] || 0))));
  const eraLimit = latestBD + META_AHEAD;
  let prev = null;
  try { prev = JSON.parse(await readFile(file, "utf8")); } catch {}
  if (!force && prev && prev.format === FORMAT && prev.eraLimit === eraLimit && Date.now() - prev.fetchedAt < MAX_AGE) {
    log(`digimonmeta: up to date (${prev.decks.length} decks, fetched ${new Date(prev.fetchedAt).toISOString()})`);
    // Card names: re-read when some not-in-game card has none (file missing, or a pack left the game's card list)
    let have = {};
    try { have = JSON.parse(await readFile(path.join(dataDir, "metacards.json"), "utf8")).cards || {}; } catch {}
    if (prev.decks.some((d) => Object.keys(d.cards).some((id) => !cards[id] && !have[id]))) {
      try { await syncMetaCards(dataDir, prev.decks, cards, log); } catch (e) { log(`  card names: ${e.message}`); }
    }
    return null;
  }
  log(`Fetching digimonmeta deck lists (formats up to BT${eraLimit})…`);
  const index = await getText(LIST_URL);
  const urls = [...new Set([...index.matchAll(/href="(https:\/\/digimonmeta\.com\/deck-list\/[^"#?]+)"/g)].map((m) => m[1].replace(/\/?$/, "/")))]
    .filter((u) => u !== LIST_URL);
  const seen = new Set();
  const decks = [];
  const pages = [];
  for (const url of urls) {
    const slug = url.split("/").filter(Boolean).pop();
    const nums = btNums(slug);
    if (nums.length && Math.min(...nums) > eraLimit) continue; // page is clearly a later format
    let list;
    try { list = parsePage(await getText(url), slug); } catch (e) { log(`  ${slug}: ${e.message}`); throw e; }
    // Format of a page = the newest booster any of its decks uses
    const era = Math.max(0, ...list.flatMap((d) => Object.keys(d.cards).flatMap(btNums)));
    pages.push({ slug, era, decks: list.length, kept: era <= eraLimit });
    if (era > eraLimit) continue;
    for (const d of list) {
      const key = [d.name, d.date, d.player, d.tournament, JSON.stringify(d.cards)].join("|");
      if (seen.has(key)) continue; // the same deck can be listed on an overview page and an era page
      seen.add(key);
      d.era = era;
      d.id = "m" + decks.length;
      decks.push(d);
    }
    log(`  ${slug}: ${list.length} decks (BT${era})`);
    await sleep(300);
  }
  if (!decks.length) throw new Error("digimonmeta: no decks parsed (page format changed?)");
  const out = { format: FORMAT, source: LIST_URL, fetchedAt: Date.now(), latestBD, eraLimit, ahead: META_AHEAD, pages, decks };
  await writeFile(file, JSON.stringify(out));
  log(`  ${decks.length} tournament decks kept`);
  try { await syncMetaCards(dataDir, decks, cards, log); } catch (e) { log(`  card names: ${e.message} (kept old metacards.json)`); }
  return { decks: decks.length, eraLimit };
}
