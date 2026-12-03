// Card value table for one colour (for incomplete recommended decks).
// Usage: node tools/score.js . <Color> [--all] [--src=all|both|alysion|mr|meta]  (pool rules: tools/pool.js)   (--all = also cards with 0% use)
// Columns: ours/own, colour% (deduped decks of that main colour), arch% (decks of the deck's `arch` list, combined),
// per-archetype %, typical copies (most common count among decks that run it), ★ staple note.
// score = colour% + arch% + 30 if staple — a starting point only; combos and the path to the complete
// archetype are judged by hand (see SKILL.md rebuild-decks).
const fs = require("fs"), path = require("path");
const P = process.argv[2] || ".", color = process.argv[3], ALL = process.argv.includes("--all");
const own = JSON.parse(fs.readFileSync(path.join(P, "data/collection.json"))).cards;
const ST = (() => { try { return JSON.parse(fs.readFileSync(path.join(P, "data/staples.json"))); } catch { return {}; } })();
const stap = ST.cards || ST;
const POOL = require("./pool")(P);
const { C, colors, pct, typ, count } = POOL;
process.argv[2] = P;
const DK = require(path.join(path.resolve(P), "tools/decks.js"))[color];
const col = POOL.decks.filter(d => d.mc === color);
const archs = DK?.arch || [];
const byArch = Object.fromEntries(archs.map(a => [a, col.filter(d => d.arch === a)]));
const archAll = Object.values(byArch).flat();
const used = { ...(DK?.egg || {}), ...(DK?.main || {}) };
const ids = new Set([...Object.keys(own).filter(id => colors(C[id]).includes(color)), ...Object.keys(used)]);
const kind = c => c.type === "Digi-Egg" ? "Egg" : c.type === "Digimon" ? "L" + c.level : c.type;
const ord = c => c.type === "Digi-Egg" ? 0 : c.type === "Digimon" ? +c.level : c.type === "Tamer" ? 8 : 9;
const rows = [...ids].filter(id => C[id] && own[id]).map(id => {
  const s = stap[id], cp = pct(col, id), ap = pct(archAll, id);
  return { id, c: C[id], cp, ap, s, score: Math.round(100 * cp + 100 * ap + (s ? 30 : 0)) };
}).filter(r => ALL || r.score > 0 || used[r.id]).sort((a, b) => ord(a.c) - ord(b.c) || b.score - a.score);
console.log(`${color} [src=${POOL.src}]: colour ${count(col)} decks | arch ${archs.map(a => `${a} ${count(byArch[a])}`).join(", ")}  (A=Alysion R=Master Rank T=tournament; % weighted, Master Rank ×1.3, Alysion-only cards from in-game decks)`);
console.log("kind   id       name                 ours/own col% arch% typ  score " + archs.map(a => a.slice(0, 8).padStart(8)).join(" ") + "  staple");
for (const r of rows) {
  const note = r.s ? "★ " + (Array.isArray(r.s) ? r.s.map(x => x.note).join("; ") : r.s.note || "") : "";
  console.log(`${kind(r.c).padEnd(6)} ${r.id.padEnd(8)} ${r.c.name.slice(0, 20).padEnd(20)} ${String(used[r.id] || 0).padStart(4)}/${own[r.id]}  ${String(Math.round(100 * r.cp)).padStart(3)}% ${String(Math.round(100 * r.ap)).padStart(4)}%  x${typ(col, r.id).padEnd(2)} ${String(r.score).padStart(4)}  ` +
    archs.map(a => (Math.round(100 * pct(byArch[a], r.id)) + "%").padStart(8)).join(" ") + "  " + note.slice(0, 60));
}
