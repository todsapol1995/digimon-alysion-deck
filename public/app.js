const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const COLORS = ["Red", "Blue", "Yellow", "Green", "Black", "Purple", "White"];
const TYPE_ORDER = { "Digi-Egg": 0, Digimon: 1, Tamer: 2, Option: 3 };
const DECK_URL = (id) => `https://alysioncards.com/decks?deck=${encodeURIComponent(id)}`;
const ALIAS_KEY = "alysion.archAlias";

let CARDS = {};
let DECKS = [];     // decks in use (deduplicated when state.dedupe is on)
let ALL_DECKS = []; // every deck from the chosen source(s), after the digimonmeta filters
let SRC_DECKS = { alysion: [], mr: [], meta: [] }; // prepared decks per source
// Deck sources (several can be on): alysioncards.com community, digimoncard.io Master Rank, digimonmeta.com tournaments
const SOURCES = { alysion: "Alysion", mr: "Master Rank", meta: "digimonmeta" };
const parseSrc = (v) => { // "both" = the old Alysion + digimonmeta setting
  const l = (v === "both" ? "alysion,meta" : v || "alysion").split(",").filter((x) => SOURCES[x]);
  return new Set(l.length ? l : ["alysion"]);
};
let META = null;    // data/metadecks.json header (fetchedAt, latestBD, eraLimit, …)
let syncedAt = 0;
const expanded = new Set();
const aliases = JSON.parse(localStorage.getItem(ALIAS_KEY) || "{}");
const state = { view: "arch", search: "", card: "", colors: new Set(), arch: "", days: 0, core: 80, flex: 30, min: 2, merge: true, types: new Set(), levels: new Set(), cards: [], cardMode: "and", staplesOnly: false,
  archLayout: localStorage.getItem("alysion.archLayout") || "grid",
  dedupe: localStorage.getItem("alysion.dedupe") !== "0",
  // Deck source: alysioncards.com community decks, digimonmeta.com tournament decks (paper TCG), or both
  srcs: parseSrc(localStorage.getItem("alysion.src")),
  metaMiss: Number(localStorage.getItem("alysion.metaMiss") ?? 0), // max copies of cards not in Alysion (-1 = any)
  metaEra: Number(localStorage.getItem("alysion.metaEra") ?? 0),   // packs ahead of the game's latest BD pack
  metaPlace: Number(localStorage.getItem("alysion.metaPlace") ?? 0), // 0 = any placement, else top N
  mrSeason: localStorage.getItem("alysion.mrSeason") || "latest" }; // Master Rank season: "latest" | "all" | "<n>" // 0 = any placement, else top N

// Exact duplicates = identical card list AND identical copy counts. Keep the newest upload of each list
// and remember how many uploads it stands for (d.dupes). Most duplicates are the same deck re-uploaded.
const listKey = (d) => Object.entries(d.cards).sort(([a], [b]) => a.localeCompare(b)).map(([id, n]) => `${id}x${n}`).join("|");
function dedupeDecks(all) {
  const groups = groupBy(all, listKey);
  return [...groups.values()].map((ds) => {
    const keep = ds.reduce((a, b) => ((b.publishedAt || 0) > (a.publishedAt || 0) ? b : a));
    keep.dupes = ds.length - 1;
    return keep;
  });
}
// Pool of decks for the chosen source; digimonmeta decks are filtered by missing cards / era / placement
const latestBD = () => META?.latestBD || 0;
const mrSeasons = () => [...new Set(SRC_DECKS.mr.map((d) => d.season).filter((s) => s != null))].sort((a, b) => a - b);
function buildPool() {
  const meta = SRC_DECKS.meta.filter((d) =>
    (state.metaMiss < 0 || d.missCopies <= state.metaMiss) &&
    d.era <= latestBD() + state.metaEra &&
    (!state.metaPlace || (d.placeNum && d.placeNum <= state.metaPlace)));
  const seasons = mrSeasons(), want = state.mrSeason === "latest" ? seasons.at(-1) : state.mrSeason === "all" ? null : Number(state.mrSeason);
  const mr = want == null ? SRC_DECKS.mr : SRC_DECKS.mr.filter((d) => d.season === want);
  ALL_DECKS = [...(state.srcs.has("alysion") ? SRC_DECKS.alysion : []), ...(state.srcs.has("mr") ? mr : []), ...(state.srcs.has("meta") ? meta : [])];
}
function applyDedupe() {
  buildPool();
  DECKS = state.dedupe ? dedupeDecks(ALL_DECKS) : ALL_DECKS;
  assignArchetypes();
  fillArchSelect();
}
const CARD_TYPES = ["Digi-Egg", "Digimon", "Tamer", "Option"];
const PACK_NAMES = { "BD-01": "New Evolution", "BD-02": "Ultimate Power", "BD-03": "Union Impact", "BD-04": "Great Legend",
  "ST-1": "Starter Gaia Red", "ST-2": "Starter Cocytus Blue", "ST-3": "Starter Heaven's Yellow", "ST-4": "Starter Giga Green",
  "ST-5": "Starter Machine Black", "ST-6": "Starter Venomous Violet", SHOP: "Shop" };
const packLabel = (p) => (p ? `${p}${PACK_NAMES[p] ? " " + PACK_NAMES[p] : ""}` : null);
let STAPLES = {}; // cardId -> [{ color, note }] from the site's "Staple Cards at Launch" guide
const stapleTitle = (id) => (STAPLES[id] || []).map((s) => `★ Staple ${s.color}: ${s.note}`).join("\n");
const stapleBadge = (id, cls = "staple") => (STAPLES[id] ? `<span class="${cls}" title="${esc(stapleTitle(id))}">★</span>` : "");

// Card type / level / staple filter: narrows which cards are listed (percentages still count every deck)
const cardVisible = (c) =>
  (!state.types.size || state.types.has(c.type)) &&
  (!state.levels.size || state.levels.has(c.level)) &&
  (!state.staplesOnly || !!STAPLES[c.id]);

// ---------- data prep ----------
function prepDeck(d) {
  const items = Object.entries(d.cards).map(([id, n]) => ({ id, n, c: CARDS[id] || notInGame(id) }));
  const colCount = {};
  for (const i of items) if (i.c.type !== "Digi-Egg" && !i.c.notInGame) for (const col of String(i.c.color).split("/")) colCount[col] = (colCount[col] || 0) + i.n;
  const colors = Object.entries(colCount).sort((a, b) => b[1] - a[1]);
  const mainColor = colors[0]?.[0] || d.metaColors?.[0] || "?";
  const total = items.reduce((s, i) => s + i.n, 0);
  // boss = Lv6+ Digimon name with best (level + 1.5*copies) score; fall back to Lv5 if the deck has no Lv6+
  const pickBoss = (minLv) => {
    const byName = {};
    for (const i of items) if (i.c.type === "Digimon" && i.c.level >= minLv) {
      const b = (byName[i.c.name] ||= { n: 0, lv: 0 });
      b.n += i.n; b.lv = Math.max(b.lv, i.c.level);
    }
    return Object.entries(byName).sort((a, b) => b[1].lv + b[1].n * 1.5 - (a[1].lv + a[1].n * 1.5))[0]?.[0];
  };
  const boss = pickBoss(6) || pickBoss(5) || "Unknown";
  const missItems = items.filter((i) => i.c.notInGame);
  return { ...d, items, ids: new Set(items.map((i) => i.id)), mainColor,
    missCopies: missItems.reduce((s, i) => s + i.n, 0), missIds: missItems.length, colors: colors.filter(([, n]) => n >= 4).map(([c]) => c), total, baseArch: `${mainColor} ${boss}` };
}

// Card that exists in the paper TCG but not (yet) in Alysion — shown as a grey box, ignored by stats
const NOT_IN_GAME = {};
function notInGame(id) { return (NOT_IN_GAME[id] ||= { id, name: id, type: "?", color: "?", level: null, notInGame: true }); }
// digimonmeta deck → same shape as an Alysion deck
function prepMeta(m) {
  const d = prepDeck({ id: m.id, name: m.name, cards: m.cards, publishedAt: m.date ? Date.parse(m.date) : 0, src: "meta",
    place: m.place, placeNum: m.placeNum, tournament: m.tournament, player: m.player, country: m.country, page: m.page, q: m.q, metaColors: m.colors });
  // Era = newest booster (BT number) the deck uses
  d.era = Math.max(0, ...Object.keys(m.cards).map((id) => +(id.match(/^BT(\d+)-/)?.[1] || 0)));
  return d;
}
// digimonmeta: the deck's own page (deckinfo2), or the deck-list page it came from for files saved before `q` existed
// digimoncard.io Master Rank deck → same shape as an Alysion deck (date = deck page date; older imports have none)
function prepMR(m) {
  return prepDeck({ id: "mr" + m.id, name: m.name, cards: m.cards, publishedAt: m.date ? Date.parse(m.date) : 0, src: "mr",
    url: m.url, player: m.pilot, season: m.season, code: m.code, cp: m.cp });
}
const deckLink = (d) => (d.src === "mr" ? d.url : d.src !== "meta" ? DECK_URL(d.id)
  : d.q ? `https://digimonmeta.com/deck-list/deckinfo2/?${d.q}` : `https://digimonmeta.com/deck-list/${encodeURIComponent(d.page || "")}/`);
const placeShort = (p) => String(p || "").replace(/(\d+)(st|nd|rd|th) Place/i, "#$1");
const metaTag = (d) => (d.src === "mr"
  ? `<span class="badge mr" title="${esc(`Master Rank Season ${d.season ?? "?"} · ${d.player || ""}${d.code ? ` · Deck code ${d.code}` : ""}${d.cp ? ` · ${d.cp.toLocaleString()} CP` : ""}`)}">👑 Master Rank</span>`
  : d.src === "meta"
  ? `<span class="badge meta" title="${esc(`${d.place} · ${d.tournament} · ${d.player} (${d.country})`)}">🏆 ${esc(placeShort(d.place))}</span>${d.missCopies ? ` <span class="badge miss" title="การ์ดที่ยังไม่มีใน Alysion ${d.missIds} แบบ">ขาด ${d.missCopies} ใบ</span>` : ""}`
  : "");

const jaccard = (a, b) => { let x = 0; for (const v of a) if (b.has(v)) x++; return x / (a.size + b.size - x || 1); };

function assignArchetypes() {
  for (const d of DECKS) d.arch = aliases[d.baseArch] || d.baseArch;
  if (!state.merge) return;
  const groups = groupBy(DECKS, (d) => d.arch);
  const big = [...groups].filter(([, ds]) => ds.length >= 3).map(([name, ds]) => {
    const cnt = {};
    for (const d of ds) for (const id of d.ids) cnt[id] = (cnt[id] || 0) + 1;
    return { name, core: new Set(Object.keys(cnt).filter((id) => cnt[id] / ds.length >= 0.5)) };
  });
  for (const [, ds] of groups) {
    if (ds.length >= 3) continue;
    for (const d of ds) {
      let best = null, score = 0;
      for (const g of big) { const s = jaccard(d.ids, g.core); if (s > score) { score = s; best = g; } }
      if (best && score >= 0.45) { d.arch = best.name; d.mergedFrom = d.baseArch; }
    }
  }
}

function groupBy(arr, fn) { const m = new Map(); for (const x of arr) { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }

function matchCardIds(query) {
  const cq = query.trim().toLowerCase();
  if (!cq) return null;
  const exact = Object.values(CARDS).filter((c) => c.id.toLowerCase() === cq);
  return new Set((exact.length ? exact : Object.values(CARDS).filter((c) => c.name.toLowerCase().includes(cq))).map((c) => c.id));
}

// Selected cards = committed chips (state.cards) + whatever is still typed in the box (live)
function cardTokens() {
  const typed = state.card.trim();
  const all = [...state.cards, ...(typed ? [typed] : [])];
  return [...new Map(all.map((t) => [t.toLowerCase(), t])).values()];
}
const tokenLabel = (t) => (CARDS[t] ? `${CARDS[t].name} (${t})` : t);
const deckHasToken = (d, ids) => [...ids].some((id) => d.ids.has(id));
function deckMatchesCards(d, tokenIds) {
  if (!tokenIds.length) return true;
  return state.cardMode === "or" ? tokenIds.some((ids) => deckHasToken(d, ids)) : tokenIds.every((ids) => deckHasToken(d, ids));
}
function addCard(id) {
  if (!state.cards.some((t) => t.toLowerCase() === id.toLowerCase())) state.cards.push(id);
  state.card = "";
  syncInputs(); render();
}
function removeCard(t) { state.cards = state.cards.filter((x) => x !== t); syncInputs(); render(); }
// also handles the not-yet-added text still typed in the box
function removeToken(t) {
  if (state.card.trim().toLowerCase() === t.toLowerCase()) state.card = "";
  removeCard(t);
}

// ignoreCard: apply every filter except the card one (used for "% of each archetype that runs this card")
function filteredDecks(ignoreCard = false) {
  const q = state.search.trim().toLowerCase();
  const tokenIds = ignoreCard ? [] : cardTokens().map(matchCardIds);
  const since = state.days ? Date.now() - state.days * 864e5 : 0;
  return DECKS.filter((d) =>
    (!q || d.name?.toLowerCase().includes(q) || d.arch.toLowerCase().includes(q)) &&
    deckMatchesCards(d, tokenIds) &&
    (!state.colors.size || state.colors.has(d.mainColor)) &&
    (!state.arch || d.arch === state.arch) &&
    (d.publishedAt || 0) >= since);
}

function analyze(decks) {
  const n = decks.length;
  const stat = {};
  for (const d of decks) for (const i of d.items) {
    if (i.c.notInGame) continue;
    const s = (stat[i.id] ||= { c: i.c, incl: 0, copies: 0, dist: [0, 0, 0, 0] });
    s.incl++; s.copies += i.n; s.dist[Math.min(i.n, 4) - 1]++;
  }
  const rows = Object.values(stat).map((s) => ({ ...s, pct: (s.incl / n) * 100, avg: s.copies / s.incl }));
  rows.sort((a, b) => b.pct - a.pct || b.avg - a.avg || (TYPE_ORDER[a.c.type] ?? 9) - (TYPE_ORDER[b.c.type] ?? 9));
  const tier = (r) => (r.pct >= state.core ? "core" : r.pct >= state.flex ? "flex" : "tech");
  const colors = {};
  for (const d of decks) colors[d.mainColor] = (colors[d.mainColor] || 0) + 1;
  return { n, rows, tier, colors };
}

// ---------- rendering ----------
const colorDot = (c) => `<span class="dot c-${esc(c)}" title="${esc(c)}"></span>`;
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" }) : "-");

function cardRow(r) {
  const el = $("#tplCardRow").content.firstElementChild.cloneNode(true);
  const img = el.querySelector("img");
  if (r.c.img) { img.src = r.c.img; img.dataset.card = r.c.id; } else img.remove();
  el.querySelector(".cname").innerHTML = `${esc(r.c.name)} <span class="badge t-${esc(r.c.type)}">${esc(r.c.type === "Digimon" && r.c.level ? "Lv." + r.c.level : r.c.type)}</span>${stapleBadge(r.c.id)}`;
  el.querySelector(".cid").innerHTML = `${colorDot(r.c.color)} ${esc(r.c.id)}`;
  el.querySelector(".fill").style.width = r.pct.toFixed(1) + "%";
  el.querySelector(".pct").textContent = `${r.pct.toFixed(0)}% (${r.incl})`;
  el.querySelector(".ccopies").innerHTML = `<b>${r.avg.toFixed(1)}</b><span class="muted">ใบ/เด็ค</span>`;
  el.querySelector(".cdist").innerHTML = r.dist.map((v, i) => `<span title="${i + 1}${i === 3 ? "+" : ""} ใบ: ${v} เด็ค" style="opacity:${v ? 0.35 + 0.65 * (v / r.incl) : 0.15}">${i + 1}×${v ? Math.round((v / r.incl) * 100) + "%" : "–"}</span>`).join("");
  el.title = `${r.c.name} — ใส่ใน ${r.incl} เด็ค`;
  el.addEventListener("click", () => addCard(r.c.id));
  return el;
}

// Grid tile: card image (copies badge) with play-rate stats underneath
function cardTile(r) {
  const el = document.createElement("div");
  el.className = "tile";
  el.title = `${r.c.name} (${r.c.id}) — คลิกข้อความเพื่อเพิ่มการ์ดนี้ในตัวกรอง`;
  const dist = r.dist.map((v, i) => (v ? `${i + 1}×${Math.round((v / r.incl) * 100)}%` : "")).filter(Boolean).join(" ");
  el.innerHTML = `
    <div class="timg">${r.c.img ? `<img loading="lazy" src="${esc(r.c.img)}" data-card="${esc(r.c.id)}" alt="${esc(r.c.name)}">` : `<div class="noimg">${esc(r.c.name)}</div>`}
      <span class="tcopies">×${r.avg.toFixed(1)}</span>${stapleBadge(r.c.id, "tstaple")}</div>
    <div class="tbar"><div class="fill" style="width:${r.pct.toFixed(1)}%"></div></div>
    <div class="tstat"><b>${r.pct.toFixed(0)}%</b> <span class="muted">(${r.incl})</span></div>
    <div class="tdist muted">${dist}</div>`;
  el.addEventListener("click", () => addCard(r.c.id));
  return el;
}

function renderArch(decks) {
  const root = $("#archView");
  root.innerHTML = "";
  const groups = [...groupBy(decks, (d) => d.arch)].filter(([, ds]) => ds.length >= state.min || state.arch).sort((a, b) => b[1].length - a[1].length);
  if (!groups.length) { root.innerHTML = `<p class="empty">ไม่พบ archetype ที่ตรงกับ filter</p>`; return; }
  for (const [name, ds] of groups) {
    const a = analyze(ds);
    const open = expanded.has(name) || groups.length === 1;
    const core = a.rows.filter((r) => a.tier(r) === "core" && cardVisible(r.c));
    const sec = document.createElement("article");
    sec.className = "arch" + (open ? " open" : "");
    sec.innerHTML = `
      <div class="ahead">
        <div class="atitle">${Object.keys(a.colors).map(colorDot).join("")} <span class="aname">${esc(name)}</span>
          <button class="icon rename" title="เปลี่ยนชื่อ / รวมกลุ่ม">✎</button></div>
        <div class="ameta"><b>${a.n}</b> เด็ค · ${((a.n / decks.length) * 100).toFixed(1)}% ของที่กรอง · core ${core.length} ใบ</div>
        <div class="apreview">${core.slice(0, 8).map((r) => r.c.img ? `<img loading="lazy" src="${esc(r.c.img)}" data-card="${esc(r.c.id)}">` : "").join("")}</div>
        <span class="chev">${open ? "▾" : "▸"}</span>
      </div>`;
    sec.querySelector(".ahead").addEventListener("click", (e) => {
      if (e.target.closest(".rename")) return;
      open ? expanded.delete(name) : expanded.add(name); render();
    });
    sec.querySelector(".rename").addEventListener("click", () => renameArch(name, ds));
    if (open) {
      const body = document.createElement("div");
      body.className = "abody";
      body.innerHTML = `<div class="layoutsw">
        <button data-l="grid" class="${state.archLayout === "grid" ? "on" : ""}">▦ ภาพการ์ด</button>
        <button data-l="list" class="${state.archLayout === "list" ? "on" : ""}">☰ รายการ</button>
        <span class="muted">ตัวเลข ×N บนการ์ด = จำนวนใบเฉลี่ยในเด็คที่ใส่ · แถบ = % ของเด็คในกลุ่มที่ใส่</span></div>`;
      body.querySelectorAll(".layoutsw button").forEach((b) => b.addEventListener("click", () => {
        state.archLayout = b.dataset.l; localStorage.setItem("alysion.archLayout", state.archLayout); render();
      }));
      for (const [t, label, desc] of [["core", "Core", `ใส่ ≥ ${state.core}%`], ["flex", "Flex", `${state.flex}–${state.core}%`], ["tech", "Tech / Spice", `< ${state.flex}%`]]) {
        const rows = a.rows.filter((r) => a.tier(r) === t && cardVisible(r.c));
        if (!rows.length) continue;
        const copies = rows.reduce((s, r) => s + r.copies, 0) / a.n;
        const box = document.createElement("div");
        box.className = `tier tier-${t}`;
        box.innerHTML = `<h4>${label} <span class="muted">${desc} · ${rows.length} การ์ด · เฉลี่ย ${copies.toFixed(1)} ใบ/เด็ค</span></h4>`;
        if (state.archLayout === "grid") {
          const grid = document.createElement("div");
          grid.className = "tgrid";
          rows.forEach((r) => grid.appendChild(cardTile(r)));
          box.appendChild(grid);
        } else {
          box.insertAdjacentHTML("beforeend", `<div class="chead muted"><span></span><span>การ์ด</span><span>% เด็คที่ใส่</span><span>เฉลี่ย</span><span>จำนวนที่ใส่ (1× 2× 3× 4×)</span></div>`);
          rows.forEach((r) => box.appendChild(cardRow(r)));
        }
        body.appendChild(box);
      }
      const list = document.createElement("details");
      list.className = "dlist";
      list.innerHTML = `<summary>รายชื่อเด็คในกลุ่มนี้ (${ds.length})</summary>` + ds.sort((x, y) => (y.publishedAt || 0) - (x.publishedAt || 0)).map((d) =>
        `<a href="${deckLink(d)}" target="_blank" rel="noopener">${esc(d.name || "(ไม่มีชื่อ)")}</a> ${metaTag(d)} <span class="muted">${fmtDate(d.publishedAt)}${d.mergedFrom ? ` · รวมมาจาก ${esc(d.mergedFrom)}` : ""}</span>`).join("<br>");
      body.appendChild(list);
      sec.appendChild(body);
    }
    root.appendChild(sec);
  }
}

function renderDecks(decks) {
  const root = $("#deckView");
  const sorted = [...decks].sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  const hasMeta = decks.some((d) => d.src !== "alysion");
  root.innerHTML = `<table class="dtable"><thead><tr><th>ชื่อเด็ค</th><th>Archetype</th><th>สี</th><th>ใบ</th>${hasMeta ? "<th>ที่มา</th>" : ""}<th>${hasMeta ? "วันที่" : "เผยแพร่"}</th><th></th></tr></thead><tbody></tbody></table>`;
  const tb = root.querySelector("tbody");
  for (const d of sorted) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${esc(d.name || "(ไม่มีชื่อ)")}${state.dedupe && d.dupes ? ` <span class="badge" title="มีเด็คที่การ์ดตรงกันทุกใบอีก ${d.dupes} เด็ค (นับรวมเป็นเด็คนี้)">+${d.dupes} ซ้ำ</span>` : ""} ${metaTag(d)}</td><td><a href="#" class="archlink">${esc(d.arch)}</a></td><td>${d.colors.map(colorDot).join("")}</td><td>${d.total}</td>${hasMeta ? `<td class="small">${d.src === "meta" ? `${esc(d.tournament)} <span class="muted">· ${esc(d.player)}</span>` : d.src === "mr" ? `Master Rank S${d.season ?? "?"} <span class="muted">· ${esc(d.player)}</span>` : `<span class="muted">Alysion</span>`}</td>` : ""}<td>${fmtDate(d.publishedAt)}</td><td><a href="${deckLink(d)}" target="_blank" rel="noopener">เปิด ↗</a></td>`;
    tr.querySelector(".archlink").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); state.arch = d.arch; state.view = "arch"; expanded.add(d.arch); syncInputs(); render(); });
    const detail = document.createElement("tr");
    detail.className = "ddetail"; detail.hidden = true;
    tr.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      if (!detail.innerHTML) {
        const items = d.items.filter((i) => cardVisible(i.c)).sort((a, b) => (TYPE_ORDER[a.c.type] ?? 9) - (TYPE_ORDER[b.c.type] ?? 9) || (a.c.level || 0) - (b.c.level || 0));
        detail.innerHTML = `<td colspan="${hasMeta ? 7 : 6}"><div class="dgrid">${items.map((i) => `<div class="dcard">${stapleBadge(i.id, "tstaple")}${imgTag(i.c)}<span>×${i.n}</span></div>`).join("")}</div></td>`;
      }
      detail.hidden = !detail.hidden;
    });
    tb.append(tr, detail);
  }
  if (!sorted.length) root.innerHTML = `<p class="empty">ไม่พบเด็คที่ตรงกับ filter</p>`;
}

// Card search panel: for each matching card, which archetypes run it, in what % of that archetype's decks, how many copies
function renderCardInsight() {
  const root = $("#cardInsight");
  const tokens = cardTokens();
  if (!tokens.length) { root.hidden = true; root.innerHTML = ""; return; }
  root.hidden = false;
  const pool = filteredDecks(true);
  const archTotals = new Map([...groupBy(pool, (d) => d.arch)].map(([k, v]) => [k, v.length]));
  const pctBar = (pct, label) => `<div class="cbar"><div class="fill" style="width:${pct.toFixed(1)}%"></div><span class="pct">${label}</span></div>`;

  // Combo summary (2+ cards): decks matching all (or any) of them, per archetype
  let combo = "";
  if (tokens.length > 1) {
    const tokenIds = tokens.map(matchCardIds);
    const hit = pool.filter((d) => deckMatchesCards(d, tokenIds));
    const rows = [...groupBy(hit, (d) => d.arch)].map(([arch, ds]) => ({ arch, n: ds.length, total: archTotals.get(arch), color: ds[0].mainColor }))
      .sort((a, b) => b.n - a.n);
    combo = `<div class="combo">
      <div class="cistat">เด็คที่ใส่${state.cardMode === "or" ? "อย่างน้อย 1 ใบจาก" : "ครบทุกใบ"}: ${tokens.map((t) => `<b>${esc(tokenLabel(t))}</b>`).join(state.cardMode === "or" ? " หรือ " : " + ")}
        → <b>${hit.length}</b> / ${pool.length} เด็ค (${pool.length ? ((hit.length / pool.length) * 100).toFixed(1) : 0}%)</div>
      ${rows.length ? `<table class="citable"><thead><tr><th>Archetype</th><th>% ของเด็คใน archetype ที่เข้าเงื่อนไข</th><th>สัดส่วน</th></tr></thead><tbody>
        ${rows.map((r) => `<tr data-arch="${esc(r.arch)}"><td>${colorDot(r.color)} ${esc(r.arch)}</td>
          <td>${pctBar((r.n / r.total) * 100, `${((r.n / r.total) * 100).toFixed(0)}% (${r.n}/${r.total})`)}</td>
          <td class="muted">${((r.n / hit.length) * 100).toFixed(0)}%</td></tr>`).join("")}</tbody></table>` : `<p class="muted">ไม่มีเด็คที่เข้าเงื่อนไข</p>`}
    </div>`;
  }

  // Per-card blocks: up to 6 cards in total across the selected tokens
  const used = [];
  for (const t of tokens) {
    const found = [...matchCardIds(t)].map((id) => ({ c: CARDS[id], decks: pool.filter((d) => d.ids.has(id)) }))
      .filter((x) => x.decks.length).sort((a, b) => b.decks.length - a.decks.length);
    used.push(...found.slice(0, tokens.length > 1 ? 2 : 6).map((x) => ({ ...x, token: t })));
  }
  const shown = used.slice(0, 6);
  root.innerHTML = `<div class="cihead"><b>ผลค้นหาการ์ด</b>
    ${tokens.map((t) => `<span class="chip on cardchip" data-t="${esc(t)}">${esc(tokenLabel(t))} <b class="x" title="เอาการ์ดนี้ออกจากตัวกรอง">✕</b></span>`).join("")}
    <button class="ghost clear">✕ ล้างการ์ดที่เลือกทั้งหมด</button></div>` + combo +
    (shown.length ? "" : `<div class="ci"><p class="muted">ไม่มีเด็คไหนใส่การ์ดที่ค้นหา (ภายใต้ filter อื่นที่เลือกอยู่)</p></div>`) +
    shown.map(({ c, decks, token }) => {
      const copies = decks.map((d) => d.cards[c.id]);
      const avg = copies.reduce((s, n) => s + n, 0) / copies.length;
      const dist = [1, 2, 3, 4].map((k) => copies.filter((n) => Math.min(n, 4) === k).length);
      const rows = [...groupBy(decks, (d) => d.arch)].map(([arch, ds]) => {
        const total = archTotals.get(arch);
        const cs = ds.map((d) => d.cards[c.id]);
        return { arch, n: ds.length, total, pct: (ds.length / total) * 100, avg: cs.reduce((s, n) => s + n, 0) / cs.length, color: ds[0].mainColor };
      }).sort((a, b) => b.n - a.n || b.pct - a.pct);
      return `<div class="ci">
        <button class="ciremove" data-t="${esc(token)}" title="เอา “${esc(tokenLabel(token))}” ออกจากตัวกรอง">✕ เอาออก</button>
        <div class="cicard">
          ${c.img ? `<img src="${esc(c.img)}" alt="" data-card="${esc(c.id)}">` : ""}
          <div>
            <div class="cname">${esc(c.name)} <span class="badge t-${esc(c.type)}">${esc(c.type === "Digimon" && c.level ? "Lv." + c.level : c.type)}</span>${stapleBadge(c.id)}</div>
            <div class="cid muted">${colorDot(c.color)} ${esc(c.id)}</div>
            <div class="cistat"><b>${decks.length}</b> / ${pool.length} เด็ค (${((decks.length / pool.length) * 100).toFixed(1)}%) · เฉลี่ย <b>${avg.toFixed(1)}</b> ใบ</div>
            <div class="cdist">${dist.map((v, i) => `<span>${i + 1}×${v ? Math.round((v / decks.length) * 100) + "%" : "–"}</span>`).join("")}</div>
          </div>
        </div>
        <table class="citable"><thead><tr><th>Archetype ที่ใส่การ์ดนี้</th><th>% ของเด็คใน archetype</th><th>เฉลี่ย</th><th>สัดส่วนผู้ใช้การ์ดนี้</th></tr></thead><tbody>
          ${rows.map((r) => `<tr data-arch="${esc(r.arch)}">
            <td>${colorDot(r.color)} ${esc(r.arch)}</td>
            <td><div class="cbar"><div class="fill" style="width:${r.pct.toFixed(1)}%"></div><span class="pct">${r.pct.toFixed(0)}% (${r.n}/${r.total})</span></div></td>
            <td>${r.avg.toFixed(1)} ใบ</td>
            <td class="muted">${((r.n / decks.length) * 100).toFixed(0)}%</td></tr>`).join("")}
        </tbody></table>
      </div>`;
    }).join("");
  root.querySelector(".clear").addEventListener("click", () => { state.card = ""; state.cards = []; syncInputs(); render(); });
  // remove one card: chip ✕ in the header or the button on its block
  root.querySelectorAll(".cihead .cardchip .x, .ciremove").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    removeToken((b.closest("[data-t]")).dataset.t);
  }));
  root.querySelectorAll("tr[data-arch]").forEach((tr) => tr.addEventListener("click", () => {
    state.arch = tr.dataset.arch; state.view = "arch"; expanded.add(state.arch); syncInputs(); render();
  }));
}

// ---------- card hover preview + detail popup ----------
const TEXT_LABELS = {
  effect: "Effect", digivolveEffect: "Inherited Effect", securityEffect: "Security Effect", aceEffect: "Ace Effect",
  optionCardEffect: "Option Effect", dualEffect: "Dual Effect", linkRequirement: "Link Requirement", linkEffect: "Link Effect", linkDP: "Link DP",
  specialDigivolve: "Special Digivolve", dnaDigivolve: "DNA Digivolve", burstDigivolve: "Burst Digivolve", digiXros: "DigiXros", assembly: "Assembly", rule: "Rule",
};
// highlight [Timing] and ＜Keyword＞ tokens
const fmtEffect = (t) => esc(t)
  .replace(/\[([^\]]+)\]/g, '<span class="kw-t">[$1]</span>')
  .replace(/(＜|&lt;)([^＞&]+)(＞|&gt;)/g, '<span class="kw-k">＜$2＞</span>')
  .replace(/\n/g, "<br>");

const preview = $("#hoverPreview");
const previewImg = preview.querySelector("img");
function placePreview(e) {
  const w = 280, h = 392, pad = 16;
  let x = e.clientX + pad, y = e.clientY - h / 2;
  if (x + w > innerWidth) x = e.clientX - w - pad;
  y = Math.max(8, Math.min(y, innerHeight - h - 8));
  preview.style.transform = `translate(${x}px, ${y}px)`;
}
document.addEventListener("mouseover", (e) => {
  const img = e.target.closest("img[data-card]");
  if (!img || !$("#cardModal").hidden) return;
  previewImg.src = img.src; preview.hidden = false; placePreview(e);
});
document.addEventListener("mousemove", (e) => { if (!preview.hidden) placePreview(e); });
document.addEventListener("mouseout", (e) => { if (e.target.closest("img[data-card]")) preview.hidden = true; });

// capture phase so the click doesn't also toggle a group / filter a row
document.addEventListener("click", (e) => {
  const img = e.target.closest("img[data-card]");
  if (!img) return;
  e.stopPropagation(); e.preventDefault();
  openCard(img.dataset.card);
}, true);

function openCard(id) {
  const c = CARDS[id];
  if (!c) return;
  preview.hidden = true;
  const m = $("#cardModal");
  m.querySelector(".mimg img").src = c.img || "";
  const n = DECKS.filter((d) => d.ids.has(id)).length;
  const facts = [
    ["Type", c.type], ["Color", c.color], ["Level", c.level ? "Lv." + c.level : null], ["Rarity", c.rarity],
    [c.type === "Option" || c.type === "Tamer" ? "Use/Play Cost" : "Play Cost", c.playCost], ["DP", c.dp],
    ["Form", c.form], ["Attribute", c.attribute], ["Trait", c.trait], ["Pack", packLabel(c.pack)],
  ].filter(([, v]) => v);
  const staple = STAPLES[id]
    ? `<div class="msec mstaple"><h4>★ Staple card (ไกด์ Staple Cards at Launch)</h4>${STAPLES[id].map((s) => `<div>${colorDot(s.color)} <b>${esc(s.color)}</b> — ${esc(s.note)}</div>`).join("")}</div>`
    : "";
  const evo = (c.evo || []).map((d) => `${colorDot(d.color)} ${esc(d.color)} Lv.${esc(d.level)} → cost ${esc(d.cost)}`).join("<br>");
  m.querySelector(".minfo").innerHTML = `
    <h2>${esc(c.name)}</h2>
    <div class="muted">${colorDot(c.color)} ${esc(c.id)}${c.restriction ? ` · <span class="restr">${esc(c.restriction)}</span>` : ""}</div>
    <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    ${staple}
    ${evo ? `<div class="msec"><h4>Digivolve</h4><div>${evo}</div></div>` : ""}
    ${Object.entries(c.text || {}).map(([k, v]) => `<div class="msec"><h4>${TEXT_LABELS[k] || k}</h4><div>${fmtEffect(v)}</div></div>`).join("") || `<p class="muted">ไม่มีข้อความความสามารถ</p>`}
    <div class="mfoot">ใส่ใน <b>${n}</b> / ${DECKS.length} เด็ค (${((n / DECKS.length) * 100).toFixed(1)}%)
      <button class="mfind">+ เพิ่มการ์ดนี้ในตัวกรอง</button></div>`;
  m.querySelector(".mfind").onclick = () => { closeCard(); addCard(id); window.scrollTo(0, 0); };
  m.hidden = false;
}
function closeCard() { $("#cardModal").hidden = true; }
$("#cardModal").addEventListener("click", (e) => { if (e.target.id === "cardModal" || e.target.closest(".mclose")) closeCard(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCard(); });

// ---------- Staple page: guide cards grouped by pack ----------
const PACK_ORDER = ["BD-01", "BD-02", "BD-03", "BD-04", "ST-1", "ST-2", "ST-3", "ST-4", "ST-5", "ST-6", "SHOP"];
const COLOR_ORDER = ["Red", "Blue", "Yellow", "Green", "Purple", "Black", "White"];
function renderStaples() {
  const root = $("#staplesView");
  root.innerHTML = "";
  const ids = Object.keys(STAPLES);
  if (!ids.length) { root.innerHTML = `<p class="empty">ยังไม่มีข้อมูล Staple — กด ↻ ดึงข้อมูลใหม่</p>`; return; }
  // Usage % uses every filter except the card search, so it stays comparable across cards
  const pool = filteredDecks(true);
  const use = (id) => { const ds = pool.filter((d) => d.ids.has(id)); return { n: ds.length, pct: pool.length ? (ds.length / pool.length) * 100 : 0,
    avg: ds.length ? ds.reduce((s, d) => s + d.cards[id], 0) / ds.length : 0 }; };
  // Sidebar colour chips filter by the colour the guide lists the card under
  const rows = ids.map((id) => ({ c: CARDS[id] || { id, name: id, type: "?" }, guide: STAPLES[id], ...use(id) }))
    .filter((r) => cardVisible(r.c) && (!state.colors.size || r.guide.some((g) => state.colors.has(g.color))));
  const byPack = groupBy(rows, (r) => r.c.pack || "?");
  const packs = [...byPack.keys()].sort((a, b) => (PACK_ORDER.indexOf(a) + 1 || 99) - (PACK_ORDER.indexOf(b) + 1 || 99));
  const colorRank = (r) => Math.min(...r.guide.map((g) => COLOR_ORDER.indexOf(g.color)));

  const head = document.createElement("div");
  head.className = "share";
  head.innerHTML = `<h3>★ Staple Cards at Launch — แยกตามซอง <span class="muted">(${rows.length} การ์ด${rows.length !== ids.length ? ` จาก ${ids.length}` : ""})</span></h3>
    <div class="sharebar">${packs.map((p, i) => `<div class="pk${i % 6}" style="flex:${byPack.get(p).length}" title="${esc(packLabel(p))}: ${byPack.get(p).length}"></div>`).join("")}</div>
    <div class="sharelegend">${packs.map((p, i) => `<a href="#pack-${esc(p)}" class="pklink"><span class="dot pk${i % 6}"></span> ${esc(packLabel(p))} <b>${byPack.get(p).length}</b></a>`).join("")}</div>
    <p class="muted small">ที่มา: <a href="https://alysioncards.com/guides/staple-cards-at-launch" target="_blank" rel="noopener">alysioncards.com/guides/staple-cards-at-launch</a> ·
      % = สัดส่วนเด็คในชุมชน (ตาม filter) ที่ใส่การ์ดนั้น · ×N = จำนวนใบเฉลี่ยในเด็คที่ใส่</p>`;
  root.appendChild(head);
  if (!rows.length) { root.insertAdjacentHTML("beforeend", `<p class="empty">ไม่มีการ์ด Staple ที่ตรงกับ filter</p>`); return; }

  for (const p of packs) {
    const list = byPack.get(p).sort((a, b) => colorRank(a) - colorRank(b) || b.pct - a.pct);
    const sec = document.createElement("article");
    sec.className = "cpanel";
    sec.id = `pack-${p}`;
    const colors = COLOR_ORDER.map((c) => [c, list.filter((r) => r.guide.some((g) => g.color === c)).length]).filter(([, n]) => n);
    sec.innerHTML = `<div class="chead2"><b>${esc(packLabel(p))}</b> <span class="muted">${list.length} การ์ด ·
      ${colors.map(([c, n]) => `${colorDot(c)} ${n}`).join(" ")}</span></div><div class="tgrid"></div>`;
    const grid = sec.querySelector(".tgrid");
    for (const r of list) {
      const el = document.createElement("div");
      el.className = "tile stile";
      el.title = `${r.c.name} (${r.c.id}) — คลิกข้อความเพื่อเพิ่มการ์ดนี้ในตัวกรอง`;
      el.innerHTML = `
        <div class="timg">${r.c.img ? `<img loading="lazy" src="${esc(r.c.img)}" data-card="${esc(r.c.id)}" alt="${esc(r.c.name)}">` : `<div class="noimg">${esc(r.c.name)}</div>`}
          ${r.n ? `<span class="tcopies">×${r.avg.toFixed(1)}</span>` : ""}</div>
        <div class="sname">${esc(r.c.name)} <span class="muted">${esc(r.c.id)}</span></div>
        <div class="tbar"><div class="fill" style="width:${r.pct.toFixed(1)}%"></div></div>
        <div class="tstat"><b>${r.pct.toFixed(0)}%</b> <span class="muted">(${r.n} เด็ค)</span></div>
        ${r.guide.map((g) => `<div class="snote">${colorDot(g.color)} ${esc(g.note)}</div>`).join("")}`;
      el.addEventListener("click", () => addCard(r.c.id));
      grid.appendChild(el);
    }
    root.appendChild(sec);
  }
}

// ---------- my collection (data/collection.json: { cards: {id: copies}, colorsEntered: [...] }) ----------
let COLL = { cards: {}, colorsEntered: [] };
const owned = (id) => COLL.cards[id] || 0;
const cardColors = (c) => String(c?.color || "").split("/").filter(Boolean);
const colorEntered = (c) => cardColors(c).some((x) => COLL.colorsEntered.includes(x));
const collColors = () => (state.colors.size ? [...state.colors] : COLL.colorsEntered);
let collMode = localStorage.getItem("alysion.collMode") || "near";
let collOnlyOwned = localStorage.getItem("alysion.collOnlyOwned") === "1";
let collSaveTimer = null;
const collMsg = (t) => { const el = $("#collSaved"); if (el) el.textContent = t; };
function saveColl() {
  if (ONLINE && !ghToken()) { collMsg("โหมดอ่านอย่างเดียว — ไม่ได้บันทึก"); return; }
  collMsg("กำลังบันทึก…");
  clearTimeout(collSaveTimer);
  collSaveTimer = setTimeout(async () => {
    try {
      if (ONLINE) { await ghSaveCollection(); collMsg("บันทึกแล้ว ✓ (เว็บจะอัปเดตใน ~1–2 นาที)"); return; }
      const r = await fetch("/api/collection", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(COLL) });
      if (!r.ok) throw new Error(await r.text());
      collMsg("บันทึกแล้ว ✓");
    } catch (e) { collMsg(`บันทึกไม่สำเร็จ: ${e.message}`); }
  }, ONLINE ? 1500 : 500);
}
const MAX_COPIES = 4; // the game keeps at most 4 copies of a card number
function setOwned(id, n) {
  n = Math.max(0, Math.min(MAX_COPIES, n));
  if (n) COLL.cards[id] = n; else delete COLL.cards[id];
  for (const col of cardColors(CARDS[id])) if (!COLL.colorsEntered.includes(col)) COLL.colorsEntered.push(col);
  COLL.updatedAt = new Date().toISOString().slice(0, 10);
  saveColl();
}
// Price per card by rarity (set by the user on the page, saved in collection.json as craftCost).
// C..SEC are crafted with CP; P (promo) can't be crafted — it is bought in the shop with coin.
const RARITIES = ["C", "U", "R", "SR", "SEC", "P"];
const COIN_RARITIES = new Set(["P"]);
const currencyOf = (c) => (COIN_RARITIES.has(c?.rarity) ? "coin" : "cp");
const craftOf = (c) => { const v = COLL.craftCost?.[c?.rarity]; return Number.isFinite(v) && v > 0 ? v : null; };
const hasCraft = () => RARITIES.some((r) => COLL.craftCost?.[r] > 0);
const fmtPrice = (c, n = 1) => (craftOf(c) ? `${(craftOf(c) * n).toLocaleString()} ${currencyOf(c) === "coin" ? "coin" : "CP"}` : "");
// Total price of [{c, n}] — cards of colours not entered yet are skipped (you may already own them)
function craftTotal(list) {
  let cost = 0, coin = 0, unpriced = 0;
  for (const m of list) {
    if (!colorEntered(m.c)) continue;
    const v = craftOf(m.c);
    if (!v) unpriced += m.n; else if (currencyOf(m.c) === "coin") coin += v * m.n; else cost += v * m.n;
  }
  return { cost, coin, unpriced };
}
const byCraft = (a, b) => a.cost - b.cost || a.coin - b.coin;
const fmtCraft = (t) => (hasCraft()
  ? `<span class="price"><b>${t.cost.toLocaleString()}</b> CP${t.coin ? ` · <b class="coin">${t.coin.toLocaleString()}</b> coin` : ""}</span>${t.unpriced ? ` <span class="muted" title="rarity ที่ยังไม่ได้ใส่ราคา">(+${t.unpriced} ใบไม่มีราคา)</span>` : ""}`
  : "");
// Missing cards grouped by pack: "BD-03 ×5 · 1,200 CP" (cards not in the game yet get their own group)
const packRank = (p) => { const m = String(p).match(/^(BD|ST|SD)-0*(\d+)$/); return m ? { BD: 0, SD: 1, ST: 2 }[m[1]] * 100 + +m[2] : p === "SHOP" ? 300 : 900; };
function packBreakdown(missing) {
  if (!missing.length) return "";
  const groups = groupBy(missing, (m) => (m.c.notInGame ? "ไม่มีในเกม" : m.c.pack || "?"));
  const rows = [...groups].sort((a, b) => packRank(a[0]) - packRank(b[0])).map(([p, ms]) => {
    const n = ms.reduce((s, m) => s + m.n, 0);
    const t = craftTotal(ms);
    const price = p === "ไม่มีในเกม" ? "" : t.cost || t.coin ? ` · ${fmtCraft(t)}` : "";
    return `<span class="packchip${p === "ไม่มีในเกม" ? " nig" : ""}" title="${esc(packLabel(p) || p)}"><b>${esc(p)}</b> ×${n}${price}</span>`;
  });
  return `<div class="packsum"><span class="muted small">ขาดแยกตามซอง:</span> ${rows.join("")}</div>`;
}
// How much of a deck's list you own (each card capped at the copies the deck runs)
function deckCompletion(d) {
  let need = 0, have = 0, unknown = 0;
  const missing = [];
  for (const i of d.items) {
    need += i.n;
    const h = Math.min(owned(i.id), i.n);
    have += h;
    if (h < i.n) { missing.push({ c: i.c, n: i.n - h }); if (!colorEntered(i.c)) unknown += i.n - h; }
  }
  return { need, have, pct: need ? (have / need) * 100 : 0, missing, unknown, craft: craftTotal(missing) };
}
let nearSort = localStorage.getItem("alysion.nearSort") || "pct";
function craftSettings() {
  const el = document.createElement("details");
  el.className = "craftset";
  el.open = !hasCraft();
  const unit = (r) => (COIN_RARITIES.has(r) ? "coin" : "CP");
  el.innerHTML = `<summary>ราคาการ์ดต่อใบ (ตาม rarity) ${hasCraft() ? `<span class="muted">${RARITIES.filter((r) => COLL.craftCost?.[r]).map((r) => `${r} ${COLL.craftCost[r]} ${unit(r)}`).join(" · ")}</span>` : `<span class="muted">— ยังไม่ได้ตั้ง ใส่ตัวเลขจากในเกมเพื่อคำนวณ</span>`}</summary>
    <div class="craftinputs">${RARITIES.map((r) => `<label title="${COIN_RARITIES.has(r) ? "คราฟไม่ได้ — แลกในร้านค้าด้วย coin" : "คราฟด้วย CP"}">${r}<input type="number" min="0" step="1" data-r="${r}" value="${COLL.craftCost?.[r] ?? ""}" placeholder="-"><span class="muted">${unit(r)}</span></label>`).join("")}</div>
    <p class="muted small">C–SEC คราฟด้วย CP · P คราฟไม่ได้ ต้องแลกร้านค้าด้วย coin (ตอนนี้ใช้ราคาเดียวกันทุกใบ)</p>`;
  el.querySelector(".craftinputs").addEventListener("change", (e) => {
    const r = e.target.dataset.r; if (!r) return;
    const v = Math.round(Number(e.target.value));
    COLL.craftCost = { ...(COLL.craftCost || {}) };
    if (v > 0) COLL.craftCost[r] = v; else delete COLL.craftCost[r];
    saveColl(); renderCollection();
  });
  return el;
}
const imgTag = (c) => (c.img ? `<img loading="lazy" src="${esc(c.img)}" data-card="${esc(c.id)}" alt="${esc(c.name)}">`
  : c.notInGame ? `<div class="noimg notingame" title="การ์ดนี้ยังไม่มีในเกม Alysion"><b>${esc(c.id)}</b><span>ไม่มีใน Alysion</span></div>` : `<div class="noimg">${esc(c.name)}</div>`);
const pctBar = (p) => `<div class="tbar"><div class="fill" style="width:${p.toFixed(1)}%"></div></div>`;

function renderCollection() {
  const root = $("#collView");
  const colors = collColors();
  const copies = Object.values(COLL.cards).reduce((a, b) => a + b, 0);
  root.innerHTML = `<div class="share">
    <h3>การ์ดของฉัน <span class="muted">(${Object.keys(COLL.cards).length} แบบ · ${copies} ใบ)</span> <span id="collSaved" class="muted small"></span></h3>
    <p class="muted small">สีที่กรอกแล้ว: ${COLL.colorsEntered.map((c) => `${colorDot(c)} ${esc(c)}`).join(" ") || "ยังไม่มี"} · กำลังดู: ${colors.map(colorDot).join(" ") || "-"}
      ${state.colors.size ? "(ตามสีที่เลือกใน filter)" : "(เลือกสีใน filter ด้านซ้ายเพื่อดู/กรอกสีอื่น)"}</p>
    <div class="modesw subnav">${[["near", "เด็คที่ใกล้ต่อได้"], ["have", "คอลเลกชัน / แก้จำนวน"], ["need", "การ์ดที่ควรหาเพิ่ม"]]
      .map(([m, l]) => `<button data-m="${m}" class="${collMode === m ? "on" : ""}">${l}</button>`).join("")}</div></div>`;
  root.querySelector(".subnav").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    collMode = b.dataset.m; localStorage.setItem("alysion.collMode", collMode); renderCollection();
  });
  root.querySelector(".share").appendChild(craftSettings());
  if (!colors.length) { root.insertAdjacentHTML("beforeend", `<p class="empty">ยังไม่ได้กรอกการ์ด — เลือกสีใน filter แล้วไปที่ "คอลเลกชัน / แก้จำนวน"</p>`); return; }
  ({ near: collNear, have: collHave, need: collNeed })[collMode](root, colors);
  if (collMode === "have") applyFolds(root, "coll-have", ":scope > .cpanel[data-fold]");
  if (collMode === "need") applyFolds(root, "coll-need", ".needpack");
}

// 1) Decks / archetypes you are closest to building
function collNear(root, colors) {
  const pool = filteredDecks(true).filter((d) => colors.includes(d.mainColor));
  if (!pool.length) { root.insertAdjacentHTML("beforeend", `<p class="empty">ไม่มีเด็คสี ${esc(colors.join(", "))} ที่ตรงกับ filter</p>`); return; }
  const comp = new Map(pool.map((d) => [d, deckCompletion(d)]));

  // Archetype view: core cards at their usual copy count
  const archs = [...groupBy(pool, (d) => d.arch)].filter(([, ds]) => ds.length >= state.min).map(([name, ds]) => {
    const core = analyze(ds).rows.filter((r) => r.pct >= state.core);
    let need = 0, have = 0;
    const miss = [];
    for (const r of core) { const t = Math.max(1, Math.round(r.avg)); need += t; const h = Math.min(owned(r.c.id), t); have += h; if (h < t) miss.push({ c: r.c, n: t - h }); }
    const best = ds.map((d) => comp.get(d)).sort((a, b) => b.pct - a.pct)[0];
    // cheapest deck of the group to complete (fewest missing cards breaks ties, e.g. before prices are set)
    const cheapDeck = [...ds].sort((x, y) => byCraft(comp.get(x).craft, comp.get(y).craft) || comp.get(y).pct - comp.get(x).pct)[0];
    const cheapest = comp.get(cheapDeck).craft;
    return { name, ds, miss, n: ds.length, core: core.length, pct: need ? (have / need) * 100 : 0, best: best.pct, craft: craftTotal(miss), cheapest, cheapDeck };
  }).sort(nearSort === "best" ? (a, b) => b.best - a.best || b.pct - a.pct
    : !hasCraft() || nearSort === "pct" ? (a, b) => b.pct - a.pct || b.best - a.best
    : nearSort === "cheap" ? (a, b) => byCraft(a.cheapest, b.cheapest) || b.pct - a.pct
    : (a, b) => byCraft(a.craft, b.craft) || b.pct - a.pct);

  const sortSw = document.createElement("div");
  sortSw.className = "modesw sortsw";
  sortSw.innerHTML = `<span class="muted small">เรียงตาม:</span>${[["pct", "% Core ครบ"], ["best", "% เด็คดีสุด"], ["craft", "CP ทำ Core ครบน้อยสุด"], ["cheap", "CP เด็คถูกสุดน้อยสุด"]]
    .map(([m, l]) => `<button data-s="${m}" class="${nearSort === m ? "on" : ""}" ${m !== "pct" && m !== "best" && !hasCraft() ? "disabled title=\"ตั้งค่าคราฟด้านบนก่อน\"" : ""}>${l}</button>`).join("")}`;
  sortSw.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled) return; nearSort = b.dataset.s; localStorage.setItem("alysion.nearSort", nearSort); renderCollection(); });
  root.appendChild(sortSw);

  const sec = document.createElement("article");
  sec.className = "cpanel";
  const cols = hasCraft() ? 6 : 4;
  sec.innerHTML = `<div class="chead2"><b>Archetype</b> <span class="muted">กดแถวเพื่อดูเด็คในกลุ่ม · % = มีการ์ด Core (≥${state.core}%) ครบตามจำนวนใบที่นิยมใส่ · เด็คดีสุด = เด็คในกลุ่มที่มีการ์ดครบมากสุด</span></div>
    <table class="dtable ctable"><thead><tr><th>Archetype</th><th>เด็ค</th><th>Core ครบ</th><th title="% การ์ดครบของเด็คที่ใกล้ครบที่สุดในกลุ่ม">เด็คดีสุด</th>${hasCraft() ? `<th title="CP / coin ที่ต้องใช้เพื่อให้มีการ์ด Core ครบ">ทำ Core ครบ</th><th title="CP / coin ของเด็คที่ถูกสุดในกลุ่มให้ครบทั้งเด็ค">เด็คถูกสุด</th>` : ""}</tr></thead><tbody>
    ${archs.map((a, i) => `<tr data-arch="${esc(a.name)}" data-i="${i}" class="archrow${collArchOpen.has(a.name) ? " open" : ""}"><td><span class="caret">▸</span> <b>${esc(a.name)}</b>
        <a href="#" class="archjump muted small" title="เปิดกลุ่มนี้ในแท็บ Archetypes">Archetypes ↗</a></td><td>${a.n}</td>
      <td class="pcell">${pctBar(a.pct)}<b>${a.pct.toFixed(0)}%</b> <span class="muted">(${a.core} ใบ)</span></td>
      <td class="pcell">${pctBar(a.best)}<b>${a.best.toFixed(0)}%</b></td>
      ${hasCraft() ? `<td>${fmtCraft(a.craft)}</td><td>${fmtCraft(a.cheapest)}</td>` : ""}</tr>
      <tr class="archexp" hidden><td colspan="${cols}"></td></tr>`).join("")}</tbody></table>`;
  // Expanded row: Core cards still missing + every deck of the archetype (each opens to its missing cards)
  const fillExp = (tr) => {
    const a = archs[tr.dataset.i], cell = tr.nextElementSibling.firstElementChild;
    if (cell.childElementCount) return;
    const ds = a.ds.map((d) => [d, comp.get(d)]).sort(nearSort !== "pct" && nearSort !== "best" && hasCraft()
      ? (x, y) => byCraft(x[1].craft, y[1].craft) || y[1].pct - x[1].pct
      : (x, y) => y[1].pct - x[1].pct || x[1].missing.length - y[1].missing.length);
    cell.innerHTML = `<div class="archexpbox">
      <div class="glabel">Core ที่ยังขาด ${a.miss.length ? `(${a.miss.reduce((s, m) => s + m.n, 0)} ใบ${hasCraft() ? ` · ${fmtCraft(a.craft)}` : ""})` : ""}</div>
      ${packBreakdown(a.miss)}${a.miss.length ? `<div class="tgrid">${a.miss.map(missTile).join("")}</div>` : `<p class="muted">มีการ์ด Core ครบแล้ว 🎉</p>`}
      <div class="glabel">เด็คที่ทำให้ครบได้ถูกสุดในกลุ่ม</div></div>`;
    const cd = comp.get(a.cheapDeck);
    const cheapRow = nearDeckRow(a.cheapDeck, cd, false);
    cheapRow.classList.add("cheapest");
    // .nearlist = one sideways-scrolling block on phones (all rows move together)
    const cheapList = document.createElement("div"); cheapList.className = "nearlist"; cheapList.appendChild(cheapRow);
    cell.firstElementChild.appendChild(cheapList);
    cell.firstElementChild.insertAdjacentHTML("beforeend", `<div class="glabel">เด็คในกลุ่มนี้ (${ds.length}) — กดเพื่อดูใบที่ขาด</div>`);
    const groupList = document.createElement("div"); groupList.className = "nearlist";
    for (const [d, c] of ds) groupList.appendChild(nearDeckRow(d, c, false));
    cell.firstElementChild.appendChild(groupList);
  };
  sec.querySelectorAll("tr.archrow").forEach((tr) => {
    if (tr.classList.contains("open")) { fillExp(tr); tr.nextElementSibling.hidden = false; }
    tr.addEventListener("click", (e) => {
      if (e.target.closest(".archjump")) { e.preventDefault(); state.arch = tr.dataset.arch; state.view = "arch"; expanded.add(state.arch); syncInputs(); render(); return; }
      const open = !tr.classList.contains("open");
      tr.classList.toggle("open", open);
      open ? collArchOpen.add(tr.dataset.arch) : collArchOpen.delete(tr.dataset.arch);
      if (open) fillExp(tr);
      tr.nextElementSibling.hidden = !open;
    });
  });
  root.appendChild(sec);

  // Deck view: top decks by completion, expandable list of missing cards
  const top = [...comp].sort(nearSort !== "pct" && nearSort !== "best" && hasCraft()
    ? (a, b) => byCraft(a[1].craft, b[1].craft) || b[1].pct - a[1].pct
    : (a, b) => b[1].pct - a[1].pct || a[1].missing.length - b[1].missing.length).slice(0, 40);
  const list = document.createElement("article");
  list.className = "cpanel";
  list.innerHTML = `<div class="chead2"><b>เด็คที่ใกล้ต่อได้</b> <span class="muted">${top.length} จาก ${pool.length} เด็ค · กดเพื่อดูใบที่ขาด</span></div>`;
  const rows = document.createElement("div"); rows.className = "nearlist";
  for (const [d, c] of top) rows.appendChild(nearDeckRow(d, c, true));
  list.appendChild(rows);
  root.appendChild(list);
}
// Archetypes opened on the "เด็คที่ใกล้ต่อได้" table (kept while re-rendering)
const collArchOpen = new Set();
const missTile = (m) => `<div class="tile"><div class="timg">${imgTag(m.c)}<span class="tcopies miss">ขาด ×${m.n}</span>${stapleBadge(m.c.id, "tstaple")}</div>
  <div class="sname">${m.c.notInGame ? `<span class="muted">ยังไม่มีในเกม</span>` : `${esc(m.c.name)}`} <span class="muted">${esc(m.c.rarity || "")} · ${esc(m.c.pack || "")}${craftOf(m.c) && colorEntered(m.c) ? ` · ${fmtPrice(m.c, m.n)}` : ""}</span></div></div>`;
// "ได้แล้ว" picker under a deck's missing cards (user 2026-12-30): pick how many of each missing card you crafted /
// bought in the game (0 … missing, card by card, P cards too), then save them all to the collection at once.
function craftPicker(missing) {
  const list = missing.filter((m) => !m.c.notInGame && owned(m.c.id) < MAX_COPIES)
    .map((m) => ({ ...m, max: Math.min(m.n, MAX_COPIES - owned(m.c.id)) })).filter((m) => m.max > 0);
  if (!list.length) return "";
  return `<details class="craftpick"><summary>✅ บันทึกการ์ดที่คราฟ/แลกมาแล้ว</summary>
    <p class="muted small">เลือกจำนวนที่ได้มาของแต่ละใบ แล้วกดบันทึกทีเดียว${ONLINE && !ghToken() ? " — <b>ต้องเปิดโหมดแก้ไข 🔒 ก่อน</b>" : ""}</p>
    <div class="cplist">${list.map((m) => `<div class="cprow" data-id="${esc(m.c.id)}" data-max="${m.max}">
      <span class="cpname">${esc(m.c.name)} <span class="muted small">${esc(m.c.id)} · ${esc(m.c.rarity || "")}${craftOf(m.c) ? ` · ${fmtPrice(m.c)}/ใบ` : ""}</span></span>
      <span class="cpstep"><button type="button" class="ghost small" data-d="-1">−</button><b>0</b><span class="muted small">/${m.max}</span><button type="button" class="ghost small" data-d="1">+</button></span></div>`).join("")}</div>
    <div class="cpbar"><button type="button" class="ghost small cpall">เลือกทั้งหมด</button> <button type="button" class="ghost small cpnone">ล้าง</button>
      <span class="cptotal muted small"></span> <button type="button" class="cpsave" disabled>บันทึกว่าได้แล้ว</button></div></details>`;
}
document.addEventListener("click", (e) => {
  const box = e.target.closest(".craftpick"); if (!box) return;
  const rows = [...box.querySelectorAll(".cprow")];
  const get = (r) => Number(r.querySelector(".cpstep b").textContent);
  const set = (r, v) => { r.querySelector(".cpstep b").textContent = Math.max(0, Math.min(Number(r.dataset.max), v)); r.classList.toggle("on", get(r) > 0); };
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.d) set(b.closest(".cprow"), get(b.closest(".cprow")) + Number(b.dataset.d));
  else if (b.classList.contains("cpall")) rows.forEach((r) => set(r, Number(r.dataset.max)));
  else if (b.classList.contains("cpnone")) rows.forEach((r) => set(r, 0));
  else if (b.classList.contains("cpsave")) {
    if (ONLINE && !ghToken()) { alert("เปิดโหมดแก้ไข 🔒 ก่อน แล้วค่อยกดบันทึก"); return; }
    const picked = rows.filter((r) => get(r) > 0);
    for (const r of picked) setOwned(r.dataset.id, owned(r.dataset.id) + get(r));
    collMsg(`เพิ่ม ${picked.reduce((s, r) => s + get(r), 0)} ใบเข้าคอลเลกชันแล้ว — กำลังบันทึก…`);
    renderCollection(); return;
  }
  const sel = rows.filter((r) => get(r) > 0).map((r) => ({ c: CARDS[r.dataset.id], n: get(r) }));
  const n = sel.reduce((s, x) => s + x.n, 0), t = craftTotal(sel);
  box.querySelector(".cptotal").innerHTML = n ? `เลือก ${n} ใบ${hasCraft() ? ` · ${fmtCraft(t)}` : ""}` : "";
  box.querySelector(".cpsave").disabled = !n;
});
// One deck as an expandable row showing the cards you're missing
function nearDeckRow(d, c, showArch) {
  const det = document.createElement("details");
  det.className = "nearrow";
  det.innerHTML = `<summary><span class="nname">${esc(d.name || "(ไม่มีชื่อ)")} ${metaTag(d)}${showArch ? ` <span class="muted">· ${esc(d.arch)}</span>` : ""}</span>
    <span class="pcell">${pctBar(c.pct)}<b>${c.pct.toFixed(0)}%</b></span>
    <span class="craftcell">${fmtCraft(c.craft)}</span>
    <span class="muted">ขาด ${c.need - c.have} ใบ${c.unknown ? ` <span title="การ์ดสีที่ยังไม่ได้กรอก อาจมีอยู่แล้ว">(${c.unknown} ใบเป็นสีที่ยังไม่กรอก)</span>` : ""}</span>
    <a href="${esc(deckLink(d))}" target="_blank" rel="noopener" class="muted small">ต้นฉบับ ↗</a></summary>
    ${packBreakdown(c.missing)}
    <div class="tgrid">${c.missing.map(missTile).join("") || `<p class="muted">ครบทุกใบแล้ว 🎉</p>`}</div>
    ${craftPicker(c.missing)}
    <details class="fulldeck"><summary>ดูการ์ดทั้งเด็ค (${d.total} ใบ)</summary><div class="dgrid"></div></details>`;
  // Whole list, drawn the first time it is opened: owned copies vs copies the deck runs
  const full = det.querySelector(".fulldeck");
  full.addEventListener("toggle", () => {
    const grid = full.querySelector(".dgrid");
    if (!full.open || grid.innerHTML) return;
    const items = [...d.items].sort((a, b) => (TYPE_ORDER[a.c.type] ?? 9) - (TYPE_ORDER[b.c.type] ?? 9) || (a.c.level || 0) - (b.c.level || 0));
    grid.innerHTML = items.map((i) => {
      const have = Math.min(owned(i.id), i.n);
      const cls = i.c.notInGame ? "" : have >= i.n ? " full" : have ? " part" : " none";
      const tip = i.c.notInGame ? "ไม่มีใน Alysion" : `มี ${owned(i.id)} ใบ · เด็คใช้ ${i.n} ใบ`;
      return `<div class="dcard own${cls}" title="${esc(tip)}">${stapleBadge(i.id, "tstaple")}${imgTag(i.c)}<span>${have}/${i.n}</span></div>`;
    }).join("");
  });
  return det;
}

// ---------- recommended decks (data/recommended.json, built by tools/report.js from owned cards) ----------
let REC = [], REC_META = {};
// Cards gained / lost since the decks were built (compares with the snapshot saved in recommended.json)
function recChanges() {
  const snap = REC_META.snapshot;
  if (!snap) return null;
  const added = [], removed = [];
  for (const id of new Set([...Object.keys(snap), ...Object.keys(COLL.cards)])) {
    const d = owned(id) - (snap[id] || 0);
    if (d > 0 && CARDS[id]) added.push({ c: CARDS[id], n: d });
    if (d < 0 && CARDS[id]) removed.push({ c: CARDS[id], n: -d });
  }
  return { added, removed };
}
const recKind = (c) => (c.type === "Digi-Egg" ? "Digi-Egg" : c.type === "Digimon" ? `Lv.${c.level}` : c.type);
const recOrder = (c) => (c.type === "Digi-Egg" ? 0 : c.type === "Digimon" ? c.level : c.type === "Tamer" ? 8 : 9);
function renderRecommended() {
  const root = $("#recView");
  const list = REC.filter((d) => !state.colors.size || state.colors.has(d.color));
  root.innerHTML = `<div class="share"><h3>เด็คแนะนำจากการ์ดที่มี <span class="muted">(${list.length} เด็ค)</span></h3>
    <p class="muted small">จัดจากการ์ดใน "การ์ดของฉัน" เท่านั้น — main 50 ใบ, Digi-Egg ≤ 5, รหัสละ ≤ 4, เคารพการ์ดที่ถูกจำกัด/แบน ·
      ถ้าแก้จำนวนการ์ดแล้วมีไม่พอ ใบนั้นจะขึ้นสีแดง · เลือกสีใน filter เพื่อดูเฉพาะสีนั้น · การ์ด ST/SD ในรายการคราฟยังไม่ยืนยันว่าคราฟได้</p>
    <div class="sharelegend">${list.map((d) => `<a href="#rec-${esc(d.color)}" class="pklink">${colorDot(d.color)} ${esc(d.color)}</a>`).join("")}</div></div>`;
  const ch = recChanges();
  if (ch && (ch.added.length || ch.removed.length)) {
    const sum = (a) => a.reduce((s, x) => s + x.n, 0);
    const byColor = {};
    for (const a of ch.added) for (const col of cardColors(a.c)) byColor[col] = (byColor[col] || 0) + a.n;
    const box = document.createElement("details");
    box.className = "recchange";
    box.innerHTML = `<summary><b>คอลเลกชันเปลี่ยนตั้งแต่จัดเด็คครั้งล่าสุด</b> (${esc(REC_META.builtAt || "?")}):
        ${ch.added.length ? `ได้เพิ่ม <b>+${sum(ch.added)}</b> ใบ ${Object.entries(byColor).map(([c, n]) => `${colorDot(c)}${n}`).join(" ")}` : ""}
        ${ch.removed.length ? ` · ลดลง <b>−${sum(ch.removed)}</b> ใบ` : ""}
        <span class="muted">— ถ้าอยากได้เด็คใหม่ พิมพ์ <code>/rebuild-decks</code> ใน Claude Code (กดเพื่อดูรายการ)</span></summary>
      ${ch.added.length ? `<div class="tgrid">${ch.added.map((a) => `<div class="tile"><div class="timg">${imgTag(a.c)}<span class="tcopies">+${a.n}</span></div>
        <div class="sname">${esc(a.c.name)} <span class="muted">${esc(a.c.id)} · ${esc(recKind(a.c))}</span></div></div>`).join("")}</div>` : ""}
      ${ch.removed.length ? `<p class="muted small">ลดลง: ${ch.removed.map((r) => `${esc(r.c.name)} ${esc(r.c.id)} −${r.n}`).join(", ")}</p>` : ""}`;
    root.appendChild(box);
  }
  if (!list.length) { root.insertAdjacentHTML("beforeend", `<p class="empty">ไม่มีเด็คแนะนำสำหรับสีที่เลือก</p>`); return; }
  for (const d of list) {
    const rows = [...Object.entries(d.egg), ...Object.entries(d.main)].map(([id, n]) => ({ c: CARDS[id], n })).filter((r) => r.c)
      .sort((a, b) => recOrder(a.c) - recOrder(b.c) || a.c.id.localeCompare(b.c.id));
    const short = rows.filter((r) => owned(r.c.id) < r.n);
    const shape = {}; for (const r of rows) shape[recKind(r.c)] = (shape[recKind(r.c)] || 0) + r.n;
    const ups = (d.ups || []).map(([id, n]) => ({ c: CARDS[id], n })).filter((u) => u.c);
    const sec = document.createElement("article");
    sec.className = "cpanel recdeck";
    sec.id = `rec-${d.color}`;
    sec.innerHTML = `<div class="chead2">${colorDot(d.color)} <b>${esc(d.name)}</b>
        <span class="muted">${Object.entries(shape).map(([k, v]) => `${esc(k)} ${v}`).join(" · ")}</span>
        ${short.length ? `<span class="recwarn">ตอนนี้มีไม่พอ ${short.length} แบบ</span>` : `<span class="recok">มีครบทุกใบ ✓</span>`}
        <button class="ghost small copybtn">คัดลอกรายการ</button></div>
      <div class="tgrid">${rows.map((r) => `<div class="tile"><div class="timg">${imgTag(r.c)}<span class="tcopies${owned(r.c.id) < r.n ? " miss" : ""}">×${r.n}</span>${stapleBadge(r.c.id, "tstaple")}</div>
        <div class="sname">${esc(r.c.name)} <span class="muted">${esc(r.c.id)} · ${esc(recKind(r.c))}${owned(r.c.id) < r.n ? ` · <b class="miss">มี ${owned(r.c.id)}</b>` : ""}</span></div></div>`).join("")}</div>
      <div class="recnotes">
        <p><b>แผนการเล่น:</b> ${esc(d.plan)}</p>
        <p><b>จุดอ่อน:</b> ${esc(d.weak)}</p>
        ${ups.length ? `<p><b>คราฟเพิ่ม (คุ้มสุด):</b> ${fmtCraft(craftTotal(ups))}</p>
        <div class="tgrid">${ups.map((u) => `<div class="tile"><div class="timg">${imgTag(u.c)}<span class="tcopies miss">+${u.n}</span></div>
          <div class="sname">${esc(u.c.name)} <span class="muted">${esc(u.c.rarity || "")} · ${esc(u.c.pack || "")}${craftOf(u.c) ? ` · ${fmtPrice(u.c, u.n)}` : ""}</span></div></div>`).join("")}</div>
        <p class="muted small">${esc(d.upsNote || "")}</p>` : ""}
      </div>`;
    sec.querySelector(".copybtn").addEventListener("click", async (e) => {
      const text = `${d.name}\n` + rows.map((r) => `${r.n} ${r.c.name} ${r.c.id}`).join("\n");
      try { await navigator.clipboard.writeText(text); e.target.textContent = "คัดลอกแล้ว ✓"; } catch { e.target.textContent = "คัดลอกไม่ได้"; }
    });
    root.appendChild(sec);
  }
}

// 2) Collection grid with +/- editing, grouped by pack
function collHave(root, colors) {
  const all = Object.values(CARDS).filter((c) => cardColors(c).some((x) => colors.includes(x)) && cardVisible(c));
  const bar = document.createElement("div");
  bar.className = "collbar";
  const stat = colors.map((col) => {
    const cs = Object.values(CARDS).filter((c) => cardColors(c).includes(col));
    const have = cs.filter((c) => owned(c.id)).length;
    return `${colorDot(col)} ${esc(col)} <b>${have}</b>/${cs.length} แบบ (${cs.length ? Math.round((have / cs.length) * 100) : 0}%)${COLL.colorsEntered.includes(col) ? "" : ` <span class="muted">· ยังไม่ได้กรอก</span>`}`;
  });
  bar.innerHTML = `<span>${stat.join(" &nbsp; ")}</span>
    <label class="check"><input type="checkbox" id="collOnly" ${collOnlyOwned ? "checked" : ""}> แสดงเฉพาะใบที่มี</label>
    <span class="muted small">กด + / − เพื่อแก้จำนวน (บันทึกลง data/collection.json อัตโนมัติ)</span>`;
  bar.querySelector("#collOnly").addEventListener("change", (e) => { collOnlyOwned = e.target.checked; localStorage.setItem("alysion.collOnlyOwned", collOnlyOwned ? "1" : "0"); renderCollection(); });
  root.appendChild(bar);

  const shown = all.filter((c) => !collOnlyOwned || owned(c.id));
  const byPack = groupBy(shown, (c) => c.pack || "?");
  const packs = [...byPack.keys()].sort((a, b) => (PACK_ORDER.indexOf(a) + 1 || 99) - (PACK_ORDER.indexOf(b) + 1 || 99));
  for (const p of packs) {
    const cs = byPack.get(p).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    const sec = document.createElement("article");
    sec.className = "cpanel";
    const have = cs.filter((c) => owned(c.id)).length;
    sec.dataset.fold = p;
    sec.innerHTML = `<div class="chead2"><b>${esc(packLabel(p) || p)}</b> <span class="muted">มี ${have}/${cs.length} แบบ</span></div><div class="tgrid"></div>`;
    const grid = sec.querySelector(".tgrid");
    for (const c of cs) {
      const el = document.createElement("div");
      el.className = "tile ctile" + (owned(c.id) ? "" : " own0");
      el.innerHTML = `<div class="timg">${imgTag(c)}${stapleBadge(c.id, "tstaple")}</div>
        <div class="sname">${esc(c.name)} <span class="muted">${esc(c.id)}</span></div>
        <div class="qty"><button data-d="-1" title="ลด">−</button><b>${owned(c.id)}</b><button data-d="1" title="เพิ่ม"${owned(c.id) >= MAX_COPIES ? " disabled" : ""}>+</button></div>`;
      el.querySelector(".qty").addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        setOwned(c.id, owned(c.id) + Number(b.dataset.d));
        el.querySelector(".qty b").textContent = owned(c.id);
        el.classList.toggle("own0", !owned(c.id));
      });
      grid.appendChild(el);
    }
    root.appendChild(sec);
  }
  if (!shown.length) root.insertAdjacentHTML("beforeend", `<p class="empty">ไม่มีการ์ดที่ตรงกับ filter</p>`);
}

// 3) Cards worth getting: popular in decks of these colours (or staples) that you own fewer of than decks usually run
function collNeed(root, colors) {
  const pool = filteredDecks(true).filter((d) => colors.includes(d.mainColor));
  const { rows, tier } = analyze(pool);
  const want = new Map();
  for (const r of rows) {
    const target = Math.max(1, Math.round(r.avg));
    if (owned(r.c.id) < target && cardVisible(r.c)) want.set(r.c.id, { c: r.c, pct: r.pct, n: r.incl, target, tier: tier(r) });
  }
  for (const [id, g] of Object.entries(STAPLES)) {
    if (want.has(id) || owned(id) || !g.some((x) => colors.includes(x.color)) || !CARDS[id] || !cardVisible(CARDS[id])) continue;
    if (!rows.some((r) => r.c.id === id)) want.set(id, { c: CARDS[id], pct: 0, n: 0, target: 1, tier: "tech" });
  }
  const list = [...want.values()].filter((w) => w.pct >= state.flex || STAPLES[w.c.id])
    .sort((a, b) => b.pct - a.pct || !!STAPLES[b.c.id] - !!STAPLES[a.c.id]);
  // Which pack holds most of the missing copies (weighted by how often decks use the card)
  const byPack = {};
  for (const w of list) {
    const p = w.c.pack || "?"; const s = (byPack[p] ||= { copies: 0, cards: 0, list: [] });
    const short = w.target - owned(w.c.id);
    s.copies += short; s.cards++; s.list.push({ c: w.c, n: short });
  }
  const packs = Object.entries(byPack).sort((a, b) => b[1].copies - a[1].copies);
  const allCraft = craftTotal(list.map((w) => ({ c: w.c, n: w.target - owned(w.c.id) })));
  const head = document.createElement("article");
  head.className = "cpanel";
  head.innerHTML = `<div class="chead2"><b>การ์ดที่ควรหาเพิ่ม</b> <span class="muted">${list.length} การ์ด · จากเด็คสี ${esc(colors.join(", "))} ${pool.length} เด็ค ·
      แสดงการ์ดที่ใส่ ≥${state.flex}% (Flex ขึ้นไป) หรือเป็น ★ Staple แต่มีไม่ถึงจำนวนใบที่นิยมใส่</span>${hasCraft() ? ` <span>· ใช้ทั้งหมด ${fmtCraft(allCraft)}</span>` : ""}</div>
    <div class="sharelegend">${packs.map(([p, s]) => `<span class="pklink" data-fold="${esc(p)}" style="cursor:pointer">${esc(packLabel(p) || p)} <b>${s.copies}</b> ใบ <span class="muted">(${s.cards} แบบ)</span>${hasCraft() ? ` ${fmtCraft(craftTotal(s.list))}` : ""}</span>`).join("")}</div>
    <div class="needpacks"></div>`;
  // One foldable group per pack (most missing copies first)
  const packBox = head.querySelector(".needpacks"), gridOf = {};
  for (const [p, st] of packs) {
    packBox.insertAdjacentHTML("beforeend", `<div class="needpack" data-fold="${esc(p)}"><div class="chead2"><b>${esc(packLabel(p) || p)}</b>
      <span class="muted">${st.copies} ใบ (${st.cards} แบบ)${hasCraft() ? ` · ${fmtCraft(craftTotal(st.list))}` : ""}</span></div><div class="tgrid"></div></div>`);
    gridOf[p] = packBox.lastElementChild.querySelector(".tgrid");
  }
  const grid = packBox;
  for (const w of list) {
    const el = document.createElement("div");
    el.className = "tile";
    el.innerHTML = `<div class="timg">${imgTag(w.c)}<span class="tcopies miss">มี ${owned(w.c.id)}/${w.target}</span>${stapleBadge(w.c.id, "tstaple")}</div>
      <div class="sname">${esc(w.c.name)} <span class="badge tier-${w.tier}">${w.tier}</span></div>
      ${pctBar(w.pct)}<div class="tstat"><b>${w.pct.toFixed(0)}%</b> <span class="muted">(${w.n} เด็ค) · ${esc(w.c.rarity || "")} · ${esc(w.c.pack || "?")}</span>
      ${craftOf(w.c) ? ` · ${fmtPrice(w.c, w.target - owned(w.c.id))}` : ""}</div>`;
    (gridOf[w.c.pack || "?"] || packBox).appendChild(el);
  }
  if (!list.length) grid.outerHTML = `<p class="empty">มีครบแล้ว หรือไม่มีการ์ดที่ตรงกับ filter</p>`;
  root.appendChild(head);
}

const statsShowAll = new Set();
function renderStats(decks) {
  const root = $("#statsView");
  root.innerHTML = "";
  if (!decks.length) { root.innerHTML = `<p class="empty">ไม่พบเด็คที่ตรงกับ filter</p>`; return; }
  const byColor = [...groupBy(decks, (d) => d.mainColor)].sort((a, b) => b[1].length - a[1].length);
  const pctOf = (n, total) => ((n / total) * 100).toFixed(1);

  // Overall color share bar
  const share = document.createElement("div");
  share.className = "share";
  share.innerHTML = `<h3>สัดส่วนเด็คตามสีหลัก <span class="muted">(${decks.length} เด็ค)</span></h3>
    <div class="sharebar">${byColor.map(([c, ds]) => `<div class="c-${esc(c)}" style="flex:${ds.length}" title="${esc(c)} ${pctOf(ds.length, decks.length)}%"></div>`).join("")}</div>
    <div class="sharelegend">${byColor.map(([c, ds]) => `<span>${colorDot(c)} ${esc(c)} <b>${pctOf(ds.length, decks.length)}%</b> <span class="muted">(${ds.length})</span></span>`).join("")}</div>`;
  root.appendChild(share);

  for (const [color, ds] of byColor) {
    const panel = document.createElement("article");
    panel.className = "cpanel";
    panel.dataset.fold = color;
    const archs = [...groupBy(ds, (d) => d.arch)].sort((a, b) => b[1].length - a[1].length);
    const a = analyze(ds);
    a.rows = a.rows.filter((r) => cardVisible(r.c));
    const showAll = statsShowAll.has(color);
    const cardRows = showAll ? a.rows : a.rows.slice(0, 15);
    panel.innerHTML = `
      <div class="chead2">${colorDot(color)} <b>${esc(color)}</b> <span class="muted">${ds.length} เด็ค · ${pctOf(ds.length, decks.length)}% ของทั้งหมด</span></div>
      <div class="cgrid">
        <div class="carchs">
          <h4>เด็คในสีนี้</h4>
          ${archs.map(([name, list]) => `<div class="arow" data-arch="${esc(name)}" title="ดูรายละเอียด archetype นี้">
              <span class="an">${esc(name)}</span>
              <div class="cbar"><div class="fill" style="width:${pctOf(list.length, ds.length)}%"></div><span class="pct">${pctOf(list.length, ds.length)}% (${list.length})</span></div>
            </div>`).join("")}
        </div>
        <div class="ccards">
          <h4>การ์ดที่ใส่บ่อยในสีนี้ <span class="muted">% ของเด็คสี${esc(color)}ที่ใส่</span></h4>
          <div class="crows"></div>
          ${a.rows.length > 15 ? `<button class="ghost more">${showAll ? "แสดงแค่ 15 อันดับแรก" : `แสดงทั้งหมด (${a.rows.length} การ์ด)`}</button>` : ""}
        </div>
      </div>`;
    const box = panel.querySelector(".crows");
    cardRows.forEach((r) => box.appendChild(cardRow(r)));
    panel.querySelectorAll(".arow").forEach((el) => el.addEventListener("click", () => {
      state.arch = el.dataset.arch; state.view = "arch"; expanded.add(state.arch); syncInputs(); render();
    }));
    panel.querySelector(".more")?.addEventListener("click", () => { showAll ? statsShowAll.delete(color) : statsShowAll.add(color); render(); });
    root.appendChild(panel);
  }
}

function renameArch(name, ds) {
  const next = prompt(`ตั้งชื่อใหม่ให้ "${name}"\n(ตั้งให้ซ้ำกับกลุ่มอื่นเพื่อรวมกลุ่ม, เว้นว่างเพื่อคืนค่าเดิม)`, name);
  if (next === null) return;
  for (const d of ds) { if (next.trim()) aliases[d.baseArch] = next.trim(); else delete aliases[d.baseArch]; }
  localStorage.setItem(ALIAS_KEY, JSON.stringify(aliases));
  assignArchetypes(); fillArchSelect(); render();
}

function fillArchSelect() {
  const sel = $("#fArch");
  const counts = [...groupBy(DECKS, (d) => d.arch)].sort((a, b) => b[1].length - a[1].length);
  sel.innerHTML = `<option value="">ทั้งหมด (${counts.length})</option>` + counts.map(([n, ds]) => `<option value="${esc(n)}">${esc(n)} (${ds.length})</option>`).join("");
  sel.value = state.arch;
}

// ---------- พรีวิวซองถัดไป: tournament decks (digimonmeta) of one era, every card counted ----------
// Archetype = the deck name players gave it, normalised (colour words/"deck" dropped, nicknames → card names, word order ignored).
let META_RAW = [], META_CARDS = {};
const PV = { era: Number(localStorage.getItem("alysion.pvEra")) || 0, place: localStorage.getItem("alysion.pvPlace") || "all",
  show: localStorage.getItem("alysion.pvShow") || "all", open: new Set(), more: false };
const PV_DROP = new Set(["red", "blue", "yellow", "green", "black", "purple", "violet", "white", "deck", "decks", "list", "the", "and", "with", "mono", "version", "ver"]);
const PV_ALIAS = { lkm: "lordknightmon", lordknight: "lordknightmon", wargrey: "wargreymon", wargey: "wargreymon", omega: "omnimon", omegamon: "omnimon",
  nidhog: "nidhoggmon", nidhogg: "nidhoggmon", granku: "grankuwagamon", ulforce: "ulforceveedramon", imperial: "imperialdramon",
  chaosduke: "chaosdukemon", metalgaruru: "metalgarurumon", garuru: "garurumon", donedevi: "donedevimon", crusader: "crusadermon",
  lilith: "lilithmon", shine: "shinegreymon", duke: "dukemon", hexe: "hexeblaumon", rafflesi: "rafflesimon", diaboro: "diaboromon", ragnal: "ragnaloardmon", maste: "", jes: "jesmon" };
let PV_NAMES = null; // "wargreymon" → "WarGreymon"
function pvNames() {
  if (PV_NAMES) return PV_NAMES;
  PV_NAMES = {};
  for (const c of [...Object.values(CARDS), ...Object.values(META_CARDS)]) {
    const n = String(c.name || "").split(/[:(]/)[0].trim();
    if (/mon$/i.test(n)) PV_NAMES[n.toLowerCase().replace(/[^a-z0-9]/g, "")] ||= n;
  }
  return PV_NAMES;
}
function pvArch(name) {
  const names = pvNames();
  const toks = String(name || "").toLowerCase().replace(/d(a|o)ne ?devi(mon)?/g, "donedevi").replace(/[^a-z0-9]+/g, " ").split(" ")
    .filter((t) => t && !PV_DROP.has(t)).map((t) => (t in PV_ALIAS ? PV_ALIAS[t] : !t.endsWith("mon") && names[t + "mon"] ? t + "mon" : t)).filter(Boolean);
  const uniq = [...new Set(toks)].sort();
  return { key: uniq.join(" "), label: uniq.map((t) => names[t] || t[0].toUpperCase() + t.slice(1)).join(" ") };
}
const pvEra = (d) => Math.max(0, ...Object.keys(d.cards).map((id) => +(id.match(/^BT(\d+)-/)?.[1] || 0)));
function pvCard(id) {
  const c = CARDS[id];
  if (c) return c;
  const m = META_CARDS[id] || {};
  return { id, name: m.name || id, img: m.img || "", notInGame: true };
}
function pvStats(decks) {
  const cnt = {};
  for (const d of decks) for (const [id, n] of Object.entries(d.cards)) { const r = (cnt[id] ||= { id, incl: 0, copies: 0 }); r.incl++; r.copies += n; }
  return Object.values(cnt).map((r) => ({ ...r, c: pvCard(r.id), pct: (r.incl / decks.length) * 100, avg: r.copies / r.incl })).sort((a, b) => b.incl - a.incl || b.copies - a.copies);
}
function pvTile(r) {
  const c = r.c, have = owned(c.id);
  const st = c.notInGame ? `<span class="pvst new">ใหม่</span>` : have ? `<span class="pvst own">มี ${have}</span>` : `<span class="pvst none">ยังไม่มี</span>`;
  return `<div class="tile pvtile" title="${esc(`${c.name} (${c.id})`)}">
    <div class="timg">${c.img ? `<img loading="lazy" src="${esc(c.img)}" data-card="${esc(c.id)}" alt="${esc(c.name)}">` : `<div class="noimg">${esc(c.name)}</div>`}
      <span class="tcopies">×${r.avg.toFixed(1)}</span>${st}</div>
    <div class="tbar"><div class="fill" style="width:${r.pct.toFixed(1)}%"></div></div>
    <div class="tstat"><b>${r.pct.toFixed(0)}%</b> <span class="muted">(${r.incl})</span></div>
    <div class="pvname">${esc(c.name)}</div></div>`;
}
const pvShowOk = (r) => PV.show === "all" || (PV.show === "new" ? r.c.notInGame : !r.c.notInGame);
function renderPreview() {
  const root = $("#pvView");
  const latest = META?.latestBD || 0;
  const all = META_RAW.map((d) => ({ ...d, era: pvEra(d) }));
  const eras = [...new Set(all.map((d) => d.era))].filter((e) => e >= latest).sort((a, b) => a - b); // current pack + later
  if (!eras.length) { root.innerHTML = `<p class="empty">ยังไม่มีข้อมูลเด็คจาก digimonmeta</p>`; return; }
  if (!eras.includes(PV.era)) PV.era = eras.find((e) => e > latest) ?? eras[eras.length - 1];
  const placeOk = (d) => PV.place === "all" || (PV.place === "1" ? d.placeNum === 1 : d.placeNum && d.placeNum <= 4);
  const decks = all.filter((d) => d.era === PV.era && placeOk(d));
  const dates = decks.map((d) => d.date).filter(Boolean).sort();
  const groups = [...groupBy(decks, (d) => pvArch(d.name).key)].map(([key, ds]) => ({ key, label: pvArch(ds[0].name).label || "(ไม่ระบุชื่อ)", ds }))
    .sort((a, b) => b.ds.length - a.ds.length);
  const big = groups.filter((g) => g.ds.length >= 3), small = groups.filter((g) => g.ds.length < 3);
  if (small.length) big.push({ key: "__other", label: `อื่นๆ (กลุ่มที่มีไม่ถึง 3 เด็ค ${small.length} กลุ่ม)`, ds: small.flatMap((g) => g.ds), other: true });
  const eraBtn = (e) => `<button class="chip${e === PV.era ? " on" : ""}" data-era="${e}">BT${e}${e <= latest ? " (ปัจจุบัน)" : ` +${e - latest}`}</button>`;
  const placeBtn = (k, l) => `<button class="chip${PV.place === k ? " on" : ""}" data-place="${k}">${l}</button>`;
  const showBtn = (k, l) => `<button class="chip${PV.show === k ? " on" : ""}" data-show="${k}">${l}</button>`;
  const cards = pvStats(decks);
  const newShare = decks.length ? cards.filter((r) => r.c.notInGame).reduce((s, r) => s + r.copies, 0) / decks.reduce((s, d) => s + Object.values(d.cards).reduce((a, b) => a + b, 0), 0) * 100 : 0;
  const shown = cards.filter(pvShowOk);
  const limit = PV.more ? shown.length : 48;
  root.innerHTML = `
    <div class="pvhead">
      <div><span class="muted">ยุค (ซองใหม่สุดที่เด็คใช้):</span> ${eras.map(eraBtn).join(" ")}</div>
      <div><span class="muted">อันดับ:</span> ${placeBtn("all", "ทั้งหมด")} ${placeBtn("4", "Top 4")} ${placeBtn("1", "#1")}</div>
    </div>
    <p class="muted pvnote"><b>${decks.length}</b> เด็คทัวร์นาเมนต์ TCG${dates.length ? ` (${fmtDate(Date.parse(dates[0]))} – ${fmtDate(Date.parse(dates[dates.length - 1]))})` : ""}
      · การ์ดที่ยังไม่มีใน Alysion = <b>${newShare.toFixed(0)}%</b> ของการ์ดในเด็ค · ชื่อ archetype มาจากชื่อเด็คที่ผู้เล่นตั้ง (รวมชื่อที่เขียนต่างกัน)
      · ข้อมูลนี้ใช้ดูเท่านั้น ไม่ใช้จัดเด็คแนะนำ</p>
    <h3 class="pvh">Archetype ยอดนิยม</h3>
    <div class="pvarchs">${big.map((g) => {
      const col = {}; for (const d of g.ds) for (const c of d.colors || []) col[c] = (col[c] || 0) + 1;
      const cols = Object.entries(col).filter(([, n]) => n / g.ds.length >= 0.3).sort((a, b) => b[1] - a[1]).map(([c]) => colorDot(c)).join("");
      const wins = g.ds.filter((d) => d.placeNum === 1).length, top4 = g.ds.filter((d) => d.placeNum && d.placeNum <= 4).length;
      const open = PV.open.has(g.key);
      const top = open ? pvStats(g.ds) : pvStats(g.ds).slice(0, 6);
      return `<article class="pvarch${open ? " open" : ""}" data-key="${esc(g.key)}">
        <div class="pvrow"><span class="pvtitle">${cols} <b>${esc(g.label)}</b></span>
          <span><b>${g.ds.length}</b> เด็ค · ${((g.ds.length / decks.length) * 100).toFixed(1)}%</span>
          <span class="muted">🏆 #1 ×${wins} · Top4 ×${top4}</span>
          <span class="pvprev">${open ? "" : top.filter((r) => r.c.img).slice(0, 6).map((r) => `<img loading="lazy" src="${esc(r.c.img)}" data-card="${esc(r.c.id)}">`).join("")}</span>
          <span class="chev">${open ? "▾" : "▸"}</span></div>
        ${open ? `<div class="pvbody">
          ${g.other ? `<p class="muted">ชื่อในกลุ่มนี้: ${esc(small.map((s) => `${s.label || "(ไม่มีชื่อ)"} ×${s.ds.length}`).join(", "))}</p>` : ""}
          <div class="tgrid">${top.filter(pvShowOk).slice(0, 40).map(pvTile).join("")}</div>
          <details class="dlist"><summary>รายชื่อเด็ค (${g.ds.length})</summary>${g.ds.slice().sort((x, y) => String(y.date).localeCompare(String(x.date))).map((d) =>
            `<a href="https://digimonmeta.com/deck-list/deckinfo2/?${esc(d.q)}" target="_blank" rel="noopener">${esc(d.name || "(ไม่มีชื่อ)")}</a> <span class="badge meta">🏆 ${esc(placeShort(d.place))}</span> <span class="muted">${esc(d.date || "")} · ${esc(d.tournament)} · ${esc(d.country)}</span>`).join("<br>")}</details>
        </div>` : ""}
      </article>`;
    }).join("")}</div>
    <h3 class="pvh">การ์ดที่ใช้บ่อย <span class="muted">(% ของ ${decks.length} เด็คที่ใส่ · ×N = ใบเฉลี่ยในเด็คที่ใส่)</span></h3>
    <div class="pvhead"><div>${showBtn("all", "ทุกใบ")} ${showBtn("new", "เฉพาะใบที่ยังไม่มีในเกม")} ${showBtn("game", "เฉพาะใบที่มีในเกมแล้ว")}</div></div>
    <div class="tgrid">${shown.slice(0, limit).map(pvTile).join("")}</div>
    ${shown.length > limit ? `<p><button class="pvmore">แสดงทั้งหมด (${shown.length} ใบ)</button></p>` : ""}`;
  root.querySelectorAll("[data-era]").forEach((b) => b.addEventListener("click", () => { PV.era = +b.dataset.era; localStorage.setItem("alysion.pvEra", PV.era); PV.open.clear(); PV.more = false; renderPreview(); }));
  root.querySelectorAll("[data-place]").forEach((b) => b.addEventListener("click", () => { PV.place = b.dataset.place; localStorage.setItem("alysion.pvPlace", PV.place); renderPreview(); }));
  root.querySelectorAll("[data-show]").forEach((b) => b.addEventListener("click", () => { PV.show = b.dataset.show; localStorage.setItem("alysion.pvShow", PV.show); PV.more = false; renderPreview(); }));
  root.querySelector(".pvmore")?.addEventListener("click", () => { PV.more = true; renderPreview(); });
  root.querySelectorAll(".pvrow").forEach((row) => row.addEventListener("click", () => {
    const k = row.parentElement.dataset.key; PV.open.has(k) ? PV.open.delete(k) : PV.open.add(k); renderPreview();
  }));
}

// ---------- Collapsible groups (stats colours, packs, recommended decks) ----------
// Closed by default; what you open stays open while the page is loaded (not saved across visits — user's choice).
const FOLD_OPEN = {}; // view → Set of open group keys
function applyFolds(root, view, sel) {
  const groups = [...root.querySelectorAll(sel)].filter((g) => g.querySelector(":scope > .chead2"));
  if (!groups.length) return;
  const open = (FOLD_OPEN[view] ||= new Set());
  const keyOf = (g, i) => g.dataset.fold || g.id || String(i);
  groups.forEach((g, i) => {
    const k = keyOf(g, i), head = g.querySelector(":scope > .chead2");
    g.classList.add("fold"); g.classList.toggle("closed", !open.has(k));
    if (!head.querySelector(".foldcaret")) head.insertAdjacentHTML("afterbegin", `<span class="foldcaret">▸</span>`);
    head.onclick = (e) => {
      if (e.target.closest("a, button, input, select, label, img")) return;
      const closed = g.classList.toggle("closed");
      closed ? open.delete(k) : open.add(k);
    };
  });
  const bar = document.createElement("div");
  bar.className = "foldbar";
  bar.innerHTML = `<button data-f="open">▾ กางทั้งหมด</button><button data-f="close">▸ ยุบทั้งหมด</button>`;
  bar.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const c = b.dataset.f === "close";
    groups.forEach((g, i) => { g.classList.toggle("closed", c); c ? open.delete(keyOf(g, i)) : open.add(keyOf(g, i)); });
  };
  groups[0].before(bar);
  // Jump links (#pack-…, #rec-…) open the group they point to
  root.querySelectorAll('a[href^="#"]').forEach((a) => {
    const i = groups.findIndex((g) => "#" + g.id === a.getAttribute("href"));
    if (i >= 0) a.addEventListener("click", () => { groups[i].classList.remove("closed"); open.add(keyOf(groups[i], i)); });
  });
  // "ควรหาเพิ่ม" summary chips: tap a pack to open it
  root.querySelectorAll(".pklink[data-fold]").forEach((a) => a.addEventListener("click", () => {
    const i = groups.findIndex((g) => g.dataset.fold === a.dataset.fold);
    if (i >= 0) { groups[i].classList.remove("closed"); open.add(keyOf(groups[i], i)); groups[i].scrollIntoView({ behavior: "smooth", block: "start" }); }
  }));
}

function render() {
  const decks = filteredDecks();
  $("#coreVal").textContent = state.core; $("#flexVal").textContent = state.flex; $("#minVal").textContent = state.min;
  const archs = new Set(decks.map((d) => d.arch)).size;
  const chips = [];
  const toks = cardTokens();
  // [label, what the ✕ clears]
  if (toks.length) chips.push([`การ์ด: ${toks.map((t) => esc(tokenLabel(t))).join(state.cardMode === "or" ? " หรือ " : " + ")}`, "cards"]);
  if (state.arch) chips.push([`archetype: ${esc(state.arch)}`, "arch"]);
  if (state.colors.size) chips.push([`สี: ${[...state.colors].map(colorDot).join("")}`, "colors"]);
  if (state.search) chips.push([`ค้นหา: ${esc(state.search)}`, "search"]);
  if (state.days) chips.push([`ภายใน ${state.days} วัน`, "days"]);
  if (state.staplesOnly) chips.push(["แสดงเฉพาะ ★ Staple", "staples"]);
  if (state.types.size || state.levels.size) chips.push([`แสดงการ์ด: ${esc([...state.types, ...[...state.levels].sort().map((l) => "Lv." + l)].join(", "))}`, "show"]);
  const removed = ALL_DECKS.length - DECKS.length;
  const srcLabel = Object.keys(SOURCES).every((k) => state.srcs.has(k)) ? "ทุกแหล่ง" : Object.keys(SOURCES).filter((k) => state.srcs.has(k)).map((k) => SOURCES[k]).join(" + ");
  $("#summary").innerHTML = `<span class="chip srcchip">${srcLabel}</span> <b>${decks.length}</b> / ${DECKS.length} เด็ค${removed ? ` <span class="muted" title="เด็คที่การ์ดตรงกันทุกใบถูกนับเป็นเด็คเดียว">(ตัดเด็คซ้ำออก ${removed})</span>` : ""} · <b>${archs}</b> archetype ${chips.map(([c, k]) => `<span class="chip on fchip">${c} <b class="x" data-clear="${k}" title="เอาตัวกรองนี้ออก">✕</b></span>`).join(" ")}`;
  $("#archView").hidden = state.view !== "arch";
  $("#statsView").hidden = state.view !== "stats";
  $("#staplesView").hidden = state.view !== "staples";
  $("#deckView").hidden = state.view !== "decks";
  $("#collView").hidden = state.view !== "coll";
  $("#recView").hidden = state.view !== "rec";
  $("#pvView").hidden = state.view !== "pv";
  $("#summary").style.display = state.view === "pv" ? "none" : "";
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));
  { // phone: the tab row scrolls sideways — keep the active tab in sight (without scrolling the page)
    const nav = $("header nav"), t = nav?.querySelector(".tab.active");
    if (t && nav.scrollWidth > nav.clientWidth) {
      const n = nav.getBoundingClientRect(), r = t.getBoundingClientRect();
      if (r.left < n.left || r.right > n.right) nav.scrollLeft += r.left - n.left - (n.width - r.width) / 2;
    }
  }
  renderCardInsight();
  ({ arch: renderArch, stats: renderStats, staples: renderStaples, decks: renderDecks, coll: renderCollection, rec: renderRecommended, pv: renderPreview })[state.view](decks);
  if (state.view === "stats") applyFolds($("#statsView"), "stats", ":scope > .cpanel[data-fold]");
  if (state.view === "staples") applyFolds($("#staplesView"), "staples", ":scope > .cpanel[id^=pack-]");
  if (state.view === "rec") applyFolds($("#recView"), "rec", ":scope > .recdeck");
}

function syncInputs() {
  $("#fSearch").value = state.search; $("#fCard").value = state.card; $("#fArch").value = state.arch; $("#fDate").value = state.days;
  $("#fStaple").checked = state.staplesOnly;
  $("#fDedupe").checked = state.dedupe;
  const allOn = Object.keys(SOURCES).every((k) => state.srcs.has(k));
  document.querySelectorAll("#fSrc button").forEach((b) => b.classList.toggle("on", b.dataset.s === "all" ? allOn : !allOn && state.srcs.has(b.dataset.s)));
  $("#metaOpts").hidden = !state.srcs.has("meta");
  $("#mrOpts").hidden = !state.srcs.has("mr");
  { const ss = mrSeasons(), cnt = (s) => SRC_DECKS.mr.filter((d) => d.season === s).length;
    if (state.mrSeason !== "latest" && state.mrSeason !== "all" && !ss.includes(Number(state.mrSeason))) state.mrSeason = "latest";
    $("#fMrSeason").innerHTML = [`<option value="latest">ซีซันล่าสุด${ss.length ? ` (S${ss.at(-1)} · ${cnt(ss.at(-1))} เด็ค)` : ""}</option>`,
      ...ss.map((s) => `<option value="${s}">ซีซัน ${s} (${cnt(s)} เด็ค)</option>`),
      `<option value="all">ทุกซีซัน (${SRC_DECKS.mr.length} เด็ค)</option>`].join("");
    $("#fMrSeason").value = state.mrSeason; }
  $("#fMiss").value = state.metaMiss; $("#fPlace").value = state.metaPlace;
  $("#fEra").innerHTML = [0, 1, 2, 3].filter((k) => !META || k <= (META.ahead ?? 3)).map((k) =>
    `<option value="${k}">${k ? `+${k} ซอง (ถึง BT${latestBD() + k})` : `ปัจจุบัน (ถึง BT${latestBD()} = BD-0${latestBD()})`}</option>`).join("");
  $("#fEra").value = state.metaEra;
  $("#metaInfo").innerHTML = META ? `digimonmeta: ${SRC_DECKS.meta.length} เด็คทัวร์นาเมนต์ (เก็บถึง BT${META.eraLimit}) · ผ่านตัวกรอง ${ALL_DECKS.filter((d) => d.src === "meta").length} เด็ค · ดึงเมื่อ ${new Date(META.fetchedAt).toLocaleDateString("th-TH")}<br>การ์ดที่ไม่มีใน Alysion ไม่นับในสถิติและการแยก archetype` : "ยังไม่มีข้อมูล digimonmeta";
  $("#fCore").value = state.core; $("#fFlex").value = state.flex; $("#fMin").value = state.min; $("#fMerge").checked = state.merge;
  document.querySelectorAll("#fColors .chip").forEach((c) => c.classList.toggle("on", state.colors.has(c.dataset.c)));
  $("#cardChips").innerHTML = state.cards.map((t) => `<span class="chip on cardchip" data-t="${esc(t)}">${esc(tokenLabel(t))} <b class="x" title="เอาออก">✕</b></span>`).join("");
  $("#cardMode").hidden = cardTokens().length < 2;
  document.querySelectorAll("#cardMode button").forEach((b) => b.classList.toggle("on", b.dataset.m === state.cardMode));
  document.querySelectorAll("#fTypes .chip").forEach((c) => c.classList.toggle("on", state.types.has(c.dataset.t)));
  document.querySelectorAll("#fLevels .chip").forEach((c) => c.classList.toggle("on", state.levels.has(Number(c.dataset.l))));
}

// ---------- online mode (GitHub Pages) ----------
// On localhost the Node server handles sync + saving. Anywhere else (GitHub Pages) the page is static:
// data is rebuilt hourly by GitHub Actions; editing the collection needs the owner's GitHub token,
// kept only in this browser's localStorage and sent only to api.github.com.
const ONLINE = !["localhost", "127.0.0.1"].includes(location.hostname) || new URLSearchParams(location.search).has("static");
const GH = (() => {
  const owner = location.hostname.endsWith(".github.io") ? location.hostname.split(".")[0] : "";
  const repo = location.pathname.split("/").filter(Boolean)[0] || location.hostname;
  return { owner, repo, branch: "main", workflow: "deploy.yml" };
})();
const TOKEN_KEY = "alysion.ghToken";
const ghToken = () => localStorage.getItem(TOKEN_KEY) || "";
let collSha = null;
async function gh(pathname, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${GH.owner}/${GH.repo}${pathname}`, {
    ...opts, headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${ghToken()}`, ...(opts.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.json().catch(() => ({}))).message || r.statusText}`);
  return r.status === 204 ? null : r.json();
}
const b64ToText = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (ch) => ch.charCodeAt(0)));
const textToB64 = (t) => { let s = ""; for (const x of new TextEncoder().encode(t)) s += String.fromCharCode(x); return btoa(s); };
async function ghLoadCollection() {
  const f = await gh(`/contents/data/collection.json?ref=${GH.branch}&t=${Date.now()}`);
  collSha = f.sha;
  return JSON.parse(b64ToText(f.content));
}
async function ghSaveCollection(retry = true) {
  const out = { updatedAt: new Date().toISOString().slice(0, 10), colorsEntered: COLL.colorsEntered, craftCost: COLL.craftCost || {}, cards: COLL.cards };
  if (!collSha) await ghLoadCollection();
  try {
    const r = await gh("/contents/data/collection.json", { method: "PUT", body: JSON.stringify({
      message: "Update collection (from website)", branch: GH.branch, sha: collSha, content: textToB64(JSON.stringify(out, null, 1)) }) });
    collSha = r.content.sha;
  } catch (e) {
    if (retry && /\b(409|422)\b/.test(e.message)) { collSha = null; return ghSaveCollection(false); } // file changed elsewhere: take the new sha, keep our edits
    throw e;
  }
}
function setEditUi() {
  const canEdit = !ONLINE || !!ghToken();
  document.body.classList.toggle("readonly", !canEdit);
  $("#modeTag").textContent = ONLINE ? (canEdit ? "· online (โหมดแก้ไข)" : "· online") : "· local";
  const b = $("#editBtn");
  b.hidden = !ONLINE;
  b.textContent = ghToken() ? "🔓 ออกจากโหมดแก้ไข" : "🔒 โหมดแก้ไข";
  b.title = ghToken() ? "ลบ token ออกจากเบราว์เซอร์นี้" : "ใส่ GitHub token (เฉพาะเจ้าของ) เพื่อแก้จำนวนการ์ด/ราคา";
}
// ---------- Master Rank update (bookmarklet on digimoncard.io → this page → GitHub) ----------
// public/masterrank-bookmarklet.js reads only the new decks on digimoncard.io and opens this page with them in
// #mr-import=<json>; we validate, merge (same rules as tools/import-masterrank.mjs) and, after the owner clicks
// save, commit data/masterrank.json with the owner's token.
let MR_DB = null; // data/masterrank.json as loaded
// digimoncard.io still uses the old BD-02 numbers (see MR_RENUMBER in tools/import-masterrank.mjs).
const MR_RENUMBER = { "BD2-005": "BD2-006", "BD2-006": "BD2-007", "BD2-007": "BD2-005" };
const toAlysionId = (id) => {
  let m = String(id).match(/^BD0*(\d+)-0*(\d+)$/);
  if (m) { const k = `BD${m[1]}-${m[2].padStart(3, "0")}`; return MR_RENUMBER[k] || k; }
  m = String(id).match(/^SD0*(\d+)-0*(\d+)$/);
  return m ? `SD${m[1]}-${m[2].padStart(2, "0")}` : String(id);
};
const mrConvert = (counts) => { const o = {}; for (const [id, n] of Object.entries(counts || {})) { const k = toAlysionId(id); o[k] = (o[k] || 0) + (Number(n) || 0); } return o; };
// New decks merged into db (decks already there are kept as they are). Returns { db, added }.
function mrMerge(db, scraped) {
  db = db && Array.isArray(db.decks) ? db : { format: 1, source: "https://digimoncard.io/category/format/alysion/master-rank", decks: [] };
  const byId = new Map(db.decks.map((d) => [d.id, d]));
  const now = new Date().toISOString();
  let added = 0;
  for (const d of scraped.decks || []) {
    const id = Number(d.id);
    const main = mrConvert(d.main), egg = mrConvert(d.egg), side = mrConvert(d.side);
    if (!id || byId.has(id) || !Object.keys(main).length) continue;
    const cards = { ...main };
    for (const [k, n] of Object.entries(egg)) cards[k] = (cards[k] || 0) + n;
    byId.set(id, { id, name: String(d.name || ""), url: String(d.url || ""), pilot: d.pilot ?? null, season: d.season ?? null, date: d.date ?? null,
      code: d.code ?? null, cp: d.cp ?? null, colors: Array.isArray(d.colors) ? d.colors : [], cards, egg: Object.keys(egg), side, addedAt: now });
    added++;
  }
  return { db: { ...db, updatedAt: now, decks: [...byId.values()].sort((a, b) => b.id - a.id) }, added };
}
async function mrSaveToGitHub(scraped, retry = true) {
  const f = await gh(`/contents/data/masterrank.json?ref=${GH.branch}&t=${Date.now()}`);
  const { db, added } = mrMerge(JSON.parse(b64ToText(f.content)), scraped);
  if (!added) return 0;
  try {
    await gh("/contents/data/masterrank.json", { method: "PUT", body: JSON.stringify({
      message: `Update Master Rank decks: +${added} (from website)`, branch: GH.branch, sha: f.sha, content: textToB64(JSON.stringify(db)) }) });
  } catch (e) {
    if (retry && /\b(409|422)\b/.test(e.message)) return mrSaveToGitHub(scraped, false); // changed meanwhile: read again
    throw e;
  }
  return added;
}
// Decks arrive in the URL fragment (#mr-import=<json>), so anyone could craft such a link: check every field,
// and save only after the owner clicks the button.
const MR_CARD_ID = /^[A-Z]{1,3}\d{0,2}-\d{1,3}$/;
function mrValidDeck(d) {
  const okCounts = (o) => o && typeof o === "object" && Object.entries(o).every(([k, n]) => MR_CARD_ID.test(k) && Number.isInteger(n) && n >= 1 && n <= 50);
  return d && Number.isInteger(d.id) && d.id > 0 && typeof d.url === "string" && d.url.startsWith("https://digimoncard.io/deck/")
    && typeof d.name === "string" && d.name.length <= 300 && okCounts(d.main) && okCounts(d.egg || {}) && okCounts(d.side || {})
    && Object.values(d.main).reduce((a, n) => a + n, 0) <= 60;
}
function mrImportReceiver() {
  if (!location.hash.startsWith("#mr-import=")) return;
  let data = null;
  try { data = JSON.parse(decodeURIComponent(location.hash.slice("#mr-import=".length))); } catch {}
  history.replaceState(null, "", location.pathname + location.search); // drop the data from the address bar
  const box = document.createElement("div");
  box.id = "mrImport";
  box.innerHTML = `<b>👑 อัปเดต Master Rank</b><div class="mrstat"></div><div class="mract"></div>`;
  document.body.appendChild(box);
  const stat = (t) => (box.querySelector(".mrstat").textContent = t);
  const act = box.querySelector(".mract");
  const button = (label, fn) => { const b = document.createElement("button"); b.textContent = label; b.onclick = fn; act.appendChild(b); };
  const decks = Array.isArray(data?.decks) ? data.decks : null;
  if (!decks || !decks.length || !decks.every(mrValidDeck)) { stat("ข้อมูลที่ส่งมาไม่ถูกต้อง — ไม่ได้บันทึกอะไร"); button("ปิด", () => box.remove()); return; }
  const pending = { scrapedAt: String(data.scrapedAt || new Date().toISOString()), decks };
  const ask = () => {
    act.innerHTML = "";
    stat(`ได้เด็คใหม่ ${decks.length} เด็คจาก digimoncard.io`);
    if (!ONLINE) { // local server: hand the file to tools/import-masterrank.mjs
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: "masterrank-scrape/1", ...pending }, null, 1)], { type: "application/json" }));
      a.download = `masterrank-new-${pending.scrapedAt.slice(0, 10)}.json`; a.textContent = "ดาวน์โหลดไฟล์ (ใช้กับ tools/import-masterrank.mjs)";
      act.appendChild(a); return;
    }
    if (!ghToken()) { stat(`ได้เด็คใหม่ ${decks.length} เด็ค — เปิดโหมดแก้ไข (🔒 มุมขวาบน) ก่อน แล้วกดบันทึก`); }
    button(`บันทึก ${decks.length} เด็คขึ้น GitHub`, save);
    button("ยกเลิก", () => box.remove());
  };
  const save = async () => {
    if (!ghToken()) { stat("ยังไม่ได้เปิดโหมดแก้ไข — กด 🔒 โหมดแก้ไข มุมขวาบนก่อน"); return; }
    act.innerHTML = "";
    stat("กำลังบันทึกขึ้น GitHub…");
    try {
      const added = await mrSaveToGitHub(pending);
      stat(added ? `เพิ่ม ${added} เด็คใหม่ · บันทึกขึ้น GitHub แล้ว ✓ (เว็บจะอัปเดตใน ~2 นาที)` : "เด็คเหล่านี้มีอยู่แล้ว — ไม่มีอะไรต้องบันทึก ✓");
      button("ปิด", () => box.remove());
    } catch (e) { stat("บันทึกไม่สำเร็จ: " + e.message); button("ลองอีกครั้ง", save); button("ยกเลิก", () => box.remove()); }
  };
  ask();
}
// Install link: the bookmarklet source with this page's URL filled in
fetch("masterrank-bookmarklet.js").then((r) => (r.ok ? r.text() : "")).then((code) => {
  const a = $("#mrBookmarklet");
  if (!code || !a) return;
  const app = location.origin + location.pathname.replace(/index\.html$/, "");
  a.href = "javascript:" + encodeURIComponent(code.replace('"__APP__"', JSON.stringify(app)));
}).catch(() => {});
$("#mrCopyCode")?.addEventListener("click", async () => {
  const code = $("#mrBookmarklet")?.getAttribute("href") || "";
  const msg = $("#mrCopyMsg");
  if (!code.startsWith("javascript:")) { msg.textContent = "ยังโหลดโค้ดไม่เสร็จ ลองใหม่อีกครั้ง"; return; }
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch {
    const ta = document.createElement("textarea"); ta.value = code; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, code.length);
    try { ok = document.execCommand("copy"); } catch {} ta.remove();
  }
  msg.textContent = ok ? "คัดลอกแล้ว ✓ ไปวางในช่อง URL ของบุ๊กมาร์ก" : "คัดลอกไม่ได้ — ลองกดค้างที่ปุ่ม 👑 ด้านบนแล้วเลือกคัดลอกลิงก์";
});
$("#mrBookmarklet")?.addEventListener("click", (e) => { e.preventDefault(); alert("ลากปุ่มนี้ไปวางที่แถบ Bookmark (Ctrl+Shift+B ถ้ายังไม่เห็นแถบ)\nแล้วกดปุ่มนั้นตอนเปิดหน้า Master Rank ของ digimoncard.io"); });

$("#editBtn").addEventListener("click", async () => {
  if (ghToken()) { if (confirm("ออกจากโหมดแก้ไข และลบ token ออกจากเบราว์เซอร์นี้?")) { localStorage.removeItem(TOKEN_KEY); collSha = null; setEditUi(); render(); } return; }
  const t = (prompt("วาง GitHub token (fine-grained, สิทธิ์ Contents + Actions: Read and write เฉพาะ repo นี้)\ntoken จะเก็บไว้ในเบราว์เซอร์นี้เท่านั้น") || "").trim();
  if (!t) return;
  localStorage.setItem(TOKEN_KEY, t);
  try {
    const info = await gh("");
    if (!info.permissions?.push) throw new Error("token นี้ไม่มีสิทธิ์เขียน repo");
    await load();
  } catch (e) { localStorage.removeItem(TOKEN_KEY); alert("ใช้ token ไม่ได้: " + e.message); }
  setEditUi(); render();
});

// ---------- boot ----------
async function load() {
  const bust = ONLINE ? `?t=${Date.now()}` : ""; // GitHub Pages caches files ~10 min
  const optional = (url) => fetch(url + bust).then((r) => (r.ok ? r.json() : { cards: {} })).catch(() => ({ cards: {} }));
  const collP = ONLINE && ghToken() ? ghLoadCollection().catch(() => optional("data/collection.json")) : optional("data/collection.json");
  const [cards, decks, staples, coll, rec, meta, mr, mcards] = await Promise.all([
    fetch("data/cards.json" + bust).then((r) => r.json()),
    fetch("data/decks.json" + bust).then((r) => r.json()),
    optional("data/staples.json"),
    collP,
    optional("data/recommended.json"),
    fetch("data/metadecks.json" + bust).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("data/masterrank.json" + bust).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("data/metacards.json" + bust).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  CARDS = cards; syncedAt = decks.syncedAt; STAPLES = staples.cards || {};
  REC = rec.decks || []; REC_META = { builtAt: rec.builtAt, snapshot: rec.collectionSnapshot || null };
  COLL = { colorsEntered: [], ...coll, cards: Object.fromEntries(Object.entries(coll.cards || {}).map(([id, n]) => [id, Math.min(n, MAX_COPIES)])) };
  MR_DB = mr;
  META_RAW = meta?.decks || []; META_CARDS = mcards?.cards || {}; PV_NAMES = null;
  SRC_DECKS = { alysion: decks.decks.map((d) => prepDeck({ ...d, src: "alysion" })), mr: (mr?.decks || []).map(prepMR), meta: (meta?.decks || []).map(prepMeta) };
  META = meta ? { fetchedAt: meta.fetchedAt, latestBD: meta.latestBD, eraLimit: meta.eraLimit, ahead: meta.ahead } : null;
  buildPool();
  DECKS = state.dedupe ? dedupeDecks(ALL_DECKS) : ALL_DECKS;
  assignArchetypes();
  const used = new Set(DECKS.flatMap((d) => [...d.ids]));
  $("#cardList").innerHTML = [...used].map((id) => CARDS[id]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
  const levels = [...new Set([...used].map((id) => CARDS[id]?.level).filter((l) => l != null))].sort((a, b) => a - b);
  $("#fLevels").innerHTML = levels.map((l) => `<button class="chip" data-l="${l}">Lv.${l}</button>`).join("");
  syncInputs();
  $("#syncInfo").textContent = `ข้อมูล ณ ${new Date(syncedAt).toLocaleString("th-TH")}`;
  fillArchSelect(); render();
}

$("#fColors").innerHTML = COLORS.map((c) => `<button class="chip" data-c="${c}">${colorDot(c)}${c}</button>`).join("");
$("#fColors").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; state.colors.has(b.dataset.c) ? state.colors.delete(b.dataset.c) : state.colors.add(b.dataset.c); syncInputs(); render(); });
// Multi-card selection
const commitTyped = () => { const t = $("#fCard").value.trim(); if (t) addCard(CARDS[t.toUpperCase()] ? t.toUpperCase() : t); };
$("#fCard").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitTyped(); } });
$("#fCard").addEventListener("input", (e) => { if (e.inputType === "insertReplacementText" || (!e.inputType && CARDS[e.target.value])) commitTyped(); }); // picked from suggestions
$("#addCardBtn").addEventListener("click", (e) => { e.preventDefault(); commitTyped(); });
$("#cardChips").addEventListener("click", (e) => { const c = e.target.closest(".cardchip"); if (c && e.target.closest(".x")) removeCard(c.dataset.t); });
$("#cardMode").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; state.cardMode = b.dataset.m; syncInputs(); render(); });

$("#fTypes").innerHTML =CARD_TYPES.map((t) => `<button class="chip" data-t="${t}">${t}</button>`).join("");
const toggleIn = (set, v) => (set.has(v) ? set.delete(v) : set.add(v));
$("#fTypes").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; toggleIn(state.types, b.dataset.t); syncInputs(); render(); });
$("#fLevels").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; toggleIn(state.levels, Number(b.dataset.l)); syncInputs(); render(); });
const bind = (id, key, parse = (v) => v, ev = "input") => $(id).addEventListener(ev, (e) => { state[key] = parse(e.target.type === "checkbox" ? e.target.checked : e.target.value); if (key === "merge") { assignArchetypes(); fillArchSelect(); } render(); });
bind("#fSearch", "search"); bind("#fCard", "card"); bind("#fArch", "arch", String, "change"); bind("#fDate", "days", Number, "change");
bind("#fStaple", "staplesOnly", Boolean, "change");
$("#fSrc").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  // "ทั้งหมด" = every source; otherwise toggle one source (at least one stays on).
  // While "ทั้งหมด" is on, clicking a single source switches to just that source.
  const all = Object.keys(SOURCES);
  if (b.dataset.s === "all") state.srcs = new Set(all);
  else if (all.every((k) => state.srcs.has(k))) state.srcs = new Set([b.dataset.s]);
  else if (state.srcs.has(b.dataset.s)) { if (state.srcs.size > 1) state.srcs.delete(b.dataset.s); }
  else state.srcs.add(b.dataset.s);
  localStorage.setItem("alysion.src", [...state.srcs].join(",")); state.arch = "";
  applyDedupe(); syncInputs(); render();
});
for (const [id, key] of [["#fMiss", "metaMiss"], ["#fEra", "metaEra"], ["#fPlace", "metaPlace"]])
  $(id).addEventListener("change", (e) => { state[key] = Number(e.target.value); localStorage.setItem("alysion." + key, state[key]); applyDedupe(); syncInputs(); render(); });
$("#fMrSeason").addEventListener("change", (e) => { state.mrSeason = e.target.value; localStorage.setItem("alysion.mrSeason", state.mrSeason); state.arch = ""; applyDedupe(); syncInputs(); render(); });
$("#fDedupe").addEventListener("change", (e) => {
  state.dedupe = e.target.checked; localStorage.setItem("alysion.dedupe", state.dedupe ? "1" : "0");
  applyDedupe(); render();
});
bind("#fCore", "core", Number); bind("#fFlex", "flex", Number); bind("#fMin", "min", Number); bind("#fMerge", "merge", Boolean, "change");
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { state.view = b.dataset.view; render(); }));
// ✕ on the filter chips in the summary line
$("#summary").addEventListener("click", (e) => {
  const k = e.target.closest("[data-clear]")?.dataset.clear; if (!k) return;
  ({ cards: () => { state.cards = []; state.card = ""; }, arch: () => (state.arch = ""), colors: () => state.colors.clear(), search: () => (state.search = ""),
    days: () => (state.days = 0), staples: () => (state.staplesOnly = false), show: () => { state.types.clear(); state.levels.clear(); } })[k]();
  syncInputs(); render();
});
$("#resetBtn").addEventListener("click", () => { Object.assign(state, { search: "", card: "", colors: new Set(), arch: "", days: 0, core: 80, flex: 30, min: 2, types: new Set(), levels: new Set(), cards: [], cardMode: "and", staplesOnly: false }); syncInputs(); render(); });
$("#refreshBtn").addEventListener("click", async () => {
  const b = $("#refreshBtn"); b.disabled = true; b.textContent = "กำลังดึง…";
  try {
    if (ONLINE) {
      // Static site: with the owner's token, ask GitHub Actions to sync + redeploy now; otherwise just reload what is published.
      if (ghToken()) { await gh(`/actions/workflows/${GH.workflow}/dispatches`, { method: "POST", body: JSON.stringify({ ref: GH.branch }) }); alert("สั่งดึงข้อมูลใหม่แล้ว — รอ ~2–3 นาทีแล้วกดอีกครั้ง/รีเฟรชหน้า"); }
      await load();
    } else { const r = await fetch("/api/refresh", { method: "POST" }); if (!r.ok) throw new Error(await r.text()); await load(); }
  }
  catch (e) { alert("ดึงข้อมูลไม่สำเร็จ: " + e.message); }
  finally { b.disabled = false; b.textContent = "↻ ดึงข้อมูลใหม่"; }
});
// On every page open/refresh: ask the server to re-sync (skipped if synced < 60s ago), then load.
// While the tab stays open: reload data every hour.
async function refreshAndLoad() {
  $("#syncInfo").textContent = "กำลังอัปเดตข้อมูล…";
  if (!ONLINE) try { await fetch("/api/refresh?maxAge=60", { method: "POST" }); } catch {}
  await load();
}
// Phones: the filter panel is folded; tapping its "Filter" heading opens/closes it
$("#filters > h3").addEventListener("click", () => $("#filters").classList.toggle("open"));
setEditUi();
mrImportReceiver();
refreshAndLoad();
setInterval(refreshAndLoad, 60 * 60 * 1000);
