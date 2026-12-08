// Adds Master Rank decks scraped from digimoncard.io into data/masterrank.json (the 3rd deck source).
//
//   node tools/import-masterrank.mjs <file.json> [more files…] [--update]
//
// Accepts the file from tools/masterrank-scrape.js (masterrank-new-*.json) and the older full export
// (alysion-master-rank-decks.json). Decks are keyed by digimoncard.io deck number: a deck already in the
// database is skipped (use --update to overwrite it with the newer copy). Card ids are converted to the
// alysioncards.com ids used everywhere else (BD04-07 → BD4-007, SD02-03 → SD2-03).
// digimoncard.io is behind a Cloudflare bot check, so this file is NOT refreshed by GitHub Actions —
// it is committed to the repo and only changes when you import.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = path.join(ROOT, "data", "masterrank.json");
const SOURCE = "https://digimoncard.io/category/format/alysion/master-rank";

// digimoncard.io still uses the old BD-02 numbers; alysioncards.com renumbered three cards to match the printed
// cards (2026-12-08): Yukinamon 007→005, Andromon 005→006, Myotismon 006→007. Keep in sync with public/app.js.
export const MR_RENUMBER = { "BD2-005": "BD2-006", "BD2-006": "BD2-007", "BD2-007": "BD2-005" };
export function toAlysionId(id) {
  let m = String(id).match(/^BD0*(\d+)-0*(\d+)$/);
  if (m) { const k = `BD${m[1]}-${m[2].padStart(3, "0")}`; return MR_RENUMBER[k] || k; }
  m = String(id).match(/^SD0*(\d+)-0*(\d+)$/);
  if (m) return `SD${m[1]}-${m[2].padStart(2, "0")}`;
  return String(id);
}
const convert = (counts) => {
  const out = {};
  for (const [id, n] of Object.entries(counts || {})) { const k = toAlysionId(id); out[k] = (out[k] || 0) + n; }
  return out;
};
const countList = (list) => (list || []).reduce((m, id) => ((m[id] = (m[id] || 0) + 1), m), {});

// Both input formats → { id, name, url, pilot, season, date, code, cp, colors, main, egg, side } (raw card ids)
function normalize(d) {
  if (d.main) return d;                                  // tools/masterrank-scrape.js
  return {                                               // older full export
    id: d.deck_num, name: d.name, url: d.url, pilot: d.pilot, season: d.season, date: d.date ?? null,
    code: d.alysion_deck_code, cp: d.synthesis_cp, colors: d.colors,
    main: countList(d.main_deck_list), egg: countList(d.egg_deck_list), side: countList(d.side_deck_list),
  };
}

async function main() {
  const args = process.argv.slice(2);
  const update = args.includes("--update");
  const files = args.filter((a) => !a.startsWith("--"));
  if (!files.length) { console.error("usage: node tools/import-masterrank.mjs <file.json> [...] [--update]"); process.exit(1); }

  let db = { format: 1, source: SOURCE, updatedAt: null, decks: [] };
  try { db = JSON.parse(await readFile(DB, "utf8")); } catch {}
  const byId = new Map(db.decks.map((d) => [d.id, d]));

  let cards = null;                                      // data/cards.json (from sync.mjs) — only used to warn
  try { cards = JSON.parse(await readFile(path.join(ROOT, "data", "cards.json"), "utf8")); } catch {}

  let added = 0, updated = 0, skipped = 0, bad = 0;
  const unknownCards = new Set();
  const now = new Date().toISOString();
  for (const file of files) {
    const input = JSON.parse(await readFile(file, "utf8"));
    for (const raw of input.decks || []) {
      const d = normalize(raw);
      const id = Number(d.id);
      const main = convert(d.main), egg = convert(d.egg), side = convert(d.side);
      const total = Object.values(main).reduce((a, b) => a + b, 0);
      if (!id || !total) { bad++; console.warn(`  skipped (no id/cards): ${d.name || d.url}`); continue; }
      if (byId.has(id) && !update) { skipped++; continue; }
      const cardsAll = { ...main };
      for (const [k, n] of Object.entries(egg)) cardsAll[k] = (cardsAll[k] || 0) + n;
      if (cards) for (const k of Object.keys({ ...cardsAll, ...side })) if (!cards[k]) unknownCards.add(k);
      const rec = {
        id, name: d.name, url: d.url, pilot: d.pilot ?? null, season: d.season ?? null, date: d.date ?? null,
        code: d.code ?? null, cp: d.cp ?? null, colors: d.colors || [],
        cards: cardsAll,                                 // main + Digi-Egg, like data/decks.json
        egg: Object.keys(egg), side,
        addedAt: byId.get(id)?.addedAt || now,
      };
      if (byId.has(id)) updated++; else added++;
      byId.set(id, rec);
    }
  }

  db.decks = [...byId.values()].sort((a, b) => b.id - a.id);
  db.updatedAt = now;
  await writeFile(DB, JSON.stringify(db));
  console.log(`masterrank.json: +${added} new, ${updated} updated, ${skipped} already there, ${bad} bad → ${db.decks.length} decks`);
  if (unknownCards.size) console.warn(`  card ids not in cards.json: ${[...unknownCards].join(", ")}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
