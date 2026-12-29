// Shared deck pool for the deck-building tools: Alysion community decks + digimoncard.io Master Rank decks
// + digimonmeta tournament decks.
// Usage: const pool = require("./pool")(projectDir, { src: "all" | "both" | "alysion" | "mr" | "meta" | "alysion,mr" … })
//   (tools read --src=… from the command line; default all; "both" = alysion,meta as before)
//
// How the two sources are combined (agreed with the user 2026-11-30):
// - Tournament decks are used only when EVERY card exists in Alysion (no stand-ins for missing cards).
// - Weight per deck: Master Rank 1.3 (in-game decks that reached the top rank — weighted highest, user 2026-12-04;
//   older seasons halved per season back: latest 1.3, previous 0.65, … — user 2026-12-29);
//   tournament 1st place 1.0, top 4 0.8, other placings 0.6; Alysion community deck 0.7.
// - Alysion-only cards (BD-xx / SD-xx ids) can never appear in a paper deck, so their play rate is computed
//   from in-game decks only (Alysion community + Master Rank). Every other card uses every source.
// - Copies are capped by the game's restriction list (data/restrictions.json → card.restriction): limited → 1.
// - Exact duplicate lists count once (the copy with the highest weight is kept).
const fs = require("fs"), path = require("path");

module.exports = function pool(P = ".", opts = {}) {
  const src = opts.src || (process.argv.find((a) => a.startsWith("--src=")) || "--src=all").slice(6);
  const use = new Set(src === "all" ? ["alysion", "mr", "meta"] : src === "both" ? ["alysion", "meta"] : src.split(","));
  const read = (f) => JSON.parse(fs.readFileSync(path.join(P, "data", f)));
  const C = read("cards.json");
  const D = read("decks.json");
  let M = { decks: [] };
  try { M = read("metadecks.json"); } catch {}
  let R = { decks: [] };
  try { R = read("masterrank.json"); } catch {}
  const colors = (c) => String(c?.color || "").split(/[\/,]/).map((s) => s.trim()).filter(Boolean);
  const cap = (id, n) => (C[id]?.restriction === "Banned" ? 0 : C[id]?.restriction ? Math.min(1, n) : Math.min(4, n));
  const capCards = (cards) => Object.fromEntries(Object.entries(cards).map(([id, n]) => [id, cap(id, n)]).filter(([, n]) => n > 0));
  const exclusive = (id) => /^(BD|SD)\d/.test(id); // Alysion-only cards
  const metaWeight = (p) => (p === 1 ? 1 : p && p <= 4 ? 0.8 : 0.6);

  const all = [];
  if (use.has("alysion")) for (const d of (Array.isArray(D) ? D : D.decks)) all.push({ id: d.id, name: d.name, src: "alysion", w: 0.7, t: d.publishedAt || 0, cards: capCards(d.cards) });
  // Older Master Rank seasons count less (user 2026-12-29): 1.3 for the latest season, halved per season back
  const mrLatest = Math.max(0, ...(R.decks || []).map((d) => d.season || 0));
  const mrW = (d) => 1.3 * 0.5 ** Math.max(0, mrLatest - (d.season || mrLatest));
  if (use.has("mr")) for (const d of R.decks || []) all.push({ id: "mr" + d.id, name: `${d.name} [Master Rank S${d.season ?? "?"}]`, src: "mr", w: mrW(d), t: Date.parse(d.date) || 0, cards: capCards(d.cards) });
  if (use.has("meta")) for (const d of M.decks || []) {
    if (!Object.keys(d.cards).every((id) => C[id])) continue; // 100% Alysion cards only
    all.push({ id: d.id, name: `${d.name} [${d.place} ${d.tournament}]`, src: "meta", w: metaWeight(d.placeNum), t: Date.parse(d.date) || 0, cards: capCards(d.cards) });
  }
  // dedupe identical lists: keep highest weight, then newest
  const seen = new Map();
  for (const d of all) {
    const k = JSON.stringify(Object.entries(d.cards).sort());
    const o = seen.get(k);
    if (!o || d.w > o.w || (d.w === o.w && d.t > o.t)) seen.set(k, d);
  }
  const decks = [...seen.values()];

  function mainColor(d) { const t = {}; for (const [id, n] of Object.entries(d.cards)) { const c = C[id]; if (!c || c.type === "Digi-Egg") continue; for (const col of colors(c)) t[col] = (t[col] || 0) + n; } return Object.entries(t).sort((a, b) => b[1] - a[1])[0]?.[0]; }
  function arch(d) { let best = null, bs = -1; for (const min of [6, 5]) { for (const [id, n] of Object.entries(d.cards)) { const c = C[id]; if (c?.type !== "Digimon" || !(c.level >= min)) continue; const s = c.level + 1.5 * n; if (s > bs) { bs = s; best = c.name; } } if (best) break; } return best || "?"; }
  for (const d of decks) { d.mc = mainColor(d); d.arch = arch(d); }

  // Decks that could run this card (Alysion-only cards: in-game decks only)
  const eligible = (ds, id) => (exclusive(id) ? ds.filter((d) => d.src !== "meta") : ds);
  const wsum = (ds) => ds.reduce((s, d) => s + d.w, 0);
  // weighted share of eligible decks that run the card (0..1)
  const pct = (ds, id) => { const e = eligible(ds, id); const t = wsum(e); return t ? wsum(e.filter((d) => d.cards[id])) / t : 0; };
  // weighted average copies among decks that run it
  const avg = (ds, id) => { const r = ds.filter((d) => d.cards[id]); const t = wsum(r); return t ? r.reduce((s, d) => s + d.w * d.cards[id], 0) / t : 0; };
  // weighted most common copy count
  const typ = (ds, id) => { const h = {}; for (const d of ds) if (d.cards[id]) h[d.cards[id]] = (h[d.cards[id]] || 0) + d.w; const e = Object.entries(h).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]; return e ? e[0] : "-"; };
  // deck count per source: A = Alysion community, R = Master Rank, T = tournament (digimonmeta)
  const count = (ds) => { const n = (s) => ds.filter((d) => d.src === s).length; return `${ds.length} (A${n("alysion")}/R${n("mr")}/T${n("meta")})`; };
  return { C, decks, src, colors, mainColor, arch, pct, avg, typ, wsum, eligible, exclusive, count };
};
