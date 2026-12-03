// Usage: node build.js <projectDir> [--src=all|both|alysion|mr|meta]  (deck pool + weights: tools/pool.js)
const fs = require("fs"), path = require("path");
const P = process.argv[2];
const POOL = require("./pool")(P);
const { C, colors } = POOL;
const COLL = JSON.parse(fs.readFileSync(path.join(P, "data/collection.json")));
let ST = {}; try { ST = JSON.parse(fs.readFileSync(path.join(P, "data/staples.json"))); } catch {}
const stapleIds = new Set(JSON.stringify(ST).match(/[A-Z]{2}\d-\d{3}/g) || []);
const own = COLL.cards;
const U = POOL.decks;
const out = {};
for (const color of ["Red", "Blue", "Yellow", "Green", "Black", "Purple"]) {
  const cd = U.filter((d) => d.mc === color);
  const usage = {}; // id -> {incl, copies}
  for (const d of cd) for (const [id, n] of Object.entries(d.cards)) { const u = (usage[id] ||= { incl: 0, copies: 0 }); u.incl += d.w; u.copies += d.w * n; }
  const archs = {};
  for (const d of cd) (archs[d.arch] ||= []).push(d);
  const archStats = Object.entries(archs).map(([a, ds]) => {
    const u = {}; for (const d of ds) for (const [id, n] of Object.entries(d.cards)) { const x = (u[id] ||= { incl: 0, copies: 0 }); x.incl += d.w; x.copies += d.w * n; }
    // average list coverage: for each card weight pct*avgCopies; owned covered = min(own, avg)
    let need = 0, have = 0;
    for (const [id, x] of Object.entries(u)) { const pct = POOL.pct(ds, id); if (pct < 0.5) continue; const avg = Math.round(x.copies / x.incl); need += avg; have += Math.min(own[id] || 0, avg); }
    // best single deck coverage
    let bestDeck = null, bestCov = -1;
    for (const d of ds) { let h = 0, t = 0; for (const [id, n] of Object.entries(d.cards)) { t += n; h += Math.min(own[id] || 0, n); } if (h / t > bestCov) { bestCov = h / t; bestDeck = d; } }
    return { arch: a, n: ds.length, w: +POOL.wsum(ds).toFixed(1), src: POOL.count(ds), core: have / need, bestCov, bestDeck: bestDeck.name, bestId: bestDeck.id, u };
  }).sort((a, b) => b.w * b.core - a.w * a.core);
  out[color] = { decks: POOL.count(cd), archStats: archStats.map(({ u, ...r }) => r) };
  // owned cards of this color with usage
  out[color].owned = Object.entries(own).filter(([id]) => colors(C[id]).includes(color)).map(([id, n]) => {
    const c = C[id], u = usage[id] || { incl: 0, copies: 0 };
    return { id, name: c.name, t: c.type[0], lv: c.level, cost: c.playCost, dp: c.dp, r: c.rarity, own: n, pct: Math.round(100 * POOL.pct(cd, id)), avg: u.incl ? +(u.copies / u.incl).toFixed(1) : 0, st: stapleIds.has(id) ? "*" : "", restr: c.restriction || "" };
  }).sort((a, b) => b.pct - a.pct);
}
fs.writeFileSync(path.join(__dirname, "analysis.json"), JSON.stringify(out, null, 1));
for (const [col, o] of Object.entries(out)) {
  console.log(`\n=== ${col} (${o.decks} decks) ===`);
  for (const a of o.archStats.slice(0, 6)) console.log(`  ${a.arch} n=${a.src} w=${a.w} core=${(a.core * 100).toFixed(0)}% best=${(a.bestCov * 100).toFixed(0)}% "${a.bestDeck}"`);
}
