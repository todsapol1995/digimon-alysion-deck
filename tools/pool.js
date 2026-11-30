// Shared deck pool for the deck-building tools: Alysion community decks + digimonmeta tournament decks.
// Usage: const pool = require("./pool")(projectDir, { src: "both" | "alysion" | "meta" })
//   (tools read --src=… from the command line; default both)
//
// How the two sources are combined (agreed with the user 2026-11-30):
// - Tournament decks are used only when EVERY card exists in Alysion (no stand-ins for missing cards).
// - Weight per deck: tournament 1st place 1.0, top 4 0.8, other placings 0.6; Alysion community deck 0.7.
// - Alysion-only cards (BD-xx / SD-xx ids) can never appear in a paper deck, so their play rate is computed
//   from Alysion decks only. Every other card uses both sources.
// - Copies are capped by the game's restriction list (data/restrictions.json → card.restriction): limited → 1.
// - Exact duplicate lists count once (the copy with the highest weight is kept).
const fs = require("fs"), path = require("path");

module.exports = function pool(P = ".", opts = {}) {
  const src = opts.src || (process.argv.find((a) => a.startsWith("--src=")) || "--src=both").slice(6);
  const read = (f) => JSON.parse(fs.readFileSync(path.join(P, "data", f)));
  const C = read("cards.json");
  const D = read("decks.json");
  let M = { decks: [] };
  try { M = read("metadecks.json"); } catch {}
  const colors = (c) => String(c?.color || "").split(/[\/,]/).map((s) => s.trim()).filter(Boolean);
  const cap = (id, n) => (C[id]?.restriction === "Banned" ? 0 : C[id]?.restriction ? Math.min(1, n) : Math.min(4, n));
  const capCards = (cards) => Object.fromEntries(Object.entries(cards).map(([id, n]) => [id, cap(id, n)]).filter(([, n]) => n > 0));
  const exclusive = (id) => /^(BD|SD)\d/.test(id); // Alysion-only cards
  const metaWeight = (p) => (p === 1 ? 1 : p && p <= 4 ? 0.8 : 0.6);

  const all = [];
  if (src !== "meta") for (const d of (Array.isArray(D) ? D : D.decks)) all.push({ id: d.id, name: d.name, src: "alysion", w: 0.7, t: d.publishedAt || 0, cards: capCards(d.cards) });
  if (src !== "alysion") for (const d of M.decks || []) {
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

  // Decks that could run this card (Alysion-only cards: Alysion decks only)
  const eligible = (ds, id) => (exclusive(id) ? ds.filter((d) => d.src === "alysion") : ds);
  const wsum = (ds) => ds.reduce((s, d) => s + d.w, 0);
  // weighted share of eligible decks that run the card (0..1)
  const pct = (ds, id) => { const e = eligible(ds, id); const t = wsum(e); return t ? wsum(e.filter((d) => d.cards[id])) / t : 0; };
  // weighted average copies among decks that run it
  const avg = (ds, id) => { const r = ds.filter((d) => d.cards[id]); const t = wsum(r); return t ? r.reduce((s, d) => s + d.w * d.cards[id], 0) / t : 0; };
  // weighted most common copy count
  const typ = (ds, id) => { const h = {}; for (const d of ds) if (d.cards[id]) h[d.cards[id]] = (h[d.cards[id]] || 0) + d.w; const e = Object.entries(h).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]; return e ? e[0] : "-"; };
  const count = (ds) => { const a = ds.filter((d) => d.src === "alysion").length; return `${ds.length} (A${a}/M${ds.length - a})`; };
  return { C, decks, src, colors, mainColor, arch, pct, avg, typ, wsum, eligible, exclusive, count };
};
