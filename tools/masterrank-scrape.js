/*
 * Master Rank decks from digimoncard.io — NEW decks only (run in your own browser)
 *
 * digimoncard.io is behind a Cloudflare bot check, so this can't run from GitHub Actions/cron.
 * Run it by hand:
 *   1. Open https://digimoncard.io/category/format/alysion/master-rank and wait for the deck list.
 *   2. F12 → Console (if Chrome asks, type: allow pasting) → paste this whole file → Enter.
 *   3. It downloads masterrank-new-<date>.json with only the decks we don't have yet.
 *   4. In the project folder:  node tools/import-masterrank.mjs "<path to that file>"
 *      then commit data/masterrank.json and push → the website picks it up.
 *
 * "Already have" = deck numbers in the published data/masterrank.json (GitHub Pages),
 * plus every deck this script has seen before in this browser (localStorage), plus KNOWN_IDS below.
 * The importer de-duplicates by deck number too, so running it twice never adds a deck twice.
 */
(async () => {
  const PUBLISHED = 'https://todsapol1995.github.io/digimon-alysion-deck/data/masterrank.json';
  const KNOWN_IDS = [];            // extra deck numbers to skip, e.g. [173873]
  const DELAY_MS = 1500;           // wait between requests to the site
  const FULL_RESCAN = false;       // true = fetch every deck again (ignores what we already have)
  const LS_KEY = 'alysion.masterrank.known';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (...a) => console.log('%c[MasterRank]', 'color:#a855f7;font-weight:bold', ...a);
  const decodeEntities = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
  const parseJsonAttr = (raw) => {               // data-* JSON, sometimes HTML-escaped twice
    if (raw == null || raw === '') return null;
    let s = raw;
    for (let i = 0; i < 3; i++) { try { return JSON.parse(s); } catch { s = decodeEntities(s); } }
    console.warn('Could not parse JSON attribute:', raw.slice(0, 120));
    return null;
  };
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
  const deckNumOf = (url) => Number((url.match(/-(\d+)$/) || [])[1]) || null;
  const count = (list) => (list || []).reduce((m, id) => ((m[id] = (m[id] || 0) + 1), m), {});

  const fetchOk = async (url, opts = {}) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await fetch(url, { credentials: 'include', ...opts });
      if (res.ok) return res;
      log(`HTTP ${res.status} for ${url} (attempt ${attempt})`);
      await sleep(DELAY_MS * attempt * 2);
    }
    throw new Error('Failed: ' + url);
  };

  // ---------- 0) which decks do we already have? ----------
  const known = new Set(KNOWN_IDS.map(Number));
  if (!FULL_RESCAN) {
    try {
      const pub = await (await fetch(PUBLISHED, { cache: 'no-store' })).json();
      (pub.decks || []).forEach((d) => known.add(Number(d.id)));
      log(`Published database: ${pub.decks?.length || 0} decks`);
    } catch (e) { log('Could not read the published database (using this browser\'s list only):', e.message); }
    try { JSON.parse(localStorage.getItem(LS_KEY) || '[]').forEach((n) => known.add(Number(n))); } catch {}
  }
  log(`Already have ${known.size} decks`);

  // ---------- 1) deck URLs, newest first; stop at the first page with nothing new ----------
  const urls = [];
  const seen = new Set();
  const addLinks = (root) => {
    let fresh = 0;
    root.querySelectorAll('a[href*="/deck/"]').forEach((a) => {
      const u = new URL(a.getAttribute('href'), location.origin);
      if (!/^\/deck\/[^/]+$/.test(u.pathname)) return;      // skip /playtest etc.
      const url = u.origin + u.pathname;
      const num = deckNumOf(url);
      if (!num || seen.has(num)) return;
      seen.add(num);
      if (!known.has(num)) { urls.push(url); fresh++; }
    });
    return fresh;
  };

  let fresh = addLinks(document);
  const btn = document.querySelector('[data-cursor-load-more]');
  let nextUrl = btn && btn.dataset.nextUrl;
  let adSlot = Number((btn && btn.dataset.adSlot) || 1);
  while (nextUrl && (fresh > 0 || FULL_RESCAN || known.size === 0)) {
    await sleep(DELAY_MS);
    const u = new URL(decodeEntities(nextUrl), location.origin);
    u.searchParams.set('ad_slot', String(adSlot++));
    const data = await (await fetchOk(u.toString(), {
      headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    })).json();
    const box = document.createElement('div');
    box.innerHTML = data.html || '';
    fresh = addLinks(box);
    log(`Listing page: ${fresh} new (${urls.length} new so far, ${seen.size} listed)`);
    nextUrl = data.hasMore && data.nextPageUrl ? data.nextPageUrl : null;
  }
  log(`${urls.length} new decks to fetch`);
  if (!urls.length) { log('Nothing new — database is up to date.'); return; }

  // ---------- 2) read each new deck ----------
  const parseDeck = (doc, url) => {
    const el = doc.querySelector('[data-deck-data]');
    if (!el) throw new Error('No deck data on page');
    const a = (n) => el.getAttribute(n);
    const deck = parseJsonAttr(a('data-deck-data')) || {};
    const header = doc.querySelector('.deck-meta-header') || doc;
    const pilotEl = [...header.querySelectorAll('span.font-medium')]
      .find((s) => /piloted by/i.test(s.parentElement?.textContent || ''));
    const season = (text(pilotEl?.parentElement) || '').match(/Season\s*(\d+)/i);
    const cp = (text(header) || '').match(/Synthesis:\s*([\d,]+)\s*CP/i);
    const dateText = [...doc.querySelectorAll('span')].map(text)
      .find((t) => /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(t || ''));
    const date = dateText ? new Date(dateText + ' UTC') : null;
    const colors = [...new Set([...header.querySelectorAll('a[href*="/category/format/"]')]
      .map((x) => x.getAttribute('href').split('/category/format/')[1])
      .filter((x) => x && !x.includes('/') && x !== 'alysion'))];
    return {
      id: Number(a('data-deck-num')) || deckNumOf(url),
      name: a('data-deck-name') || text(doc.querySelector('h1')),
      url,
      pilot: text(pilotEl),
      season: season ? Number(season[1]) : null,
      date: date && !isNaN(date) ? date.toISOString().slice(0, 10) : null,
      code: text(header.querySelector('[data-alysion-code-value]')),
      cp: cp ? Number(cp[1].replace(/,/g, '')) : null,
      colors,
      main: count(deck.mainDeck),     // card ids as digimoncard.io writes them (BD04-07); the importer converts
      egg: count(deck.eggDeck),
      side: count(deck.sideDeck),
    };
  };

  const decks = [];
  const failed = [];
  for (let i = 0; i < urls.length; i++) {
    try {
      if (i > 0) await sleep(DELAY_MS);
      const html = await (await fetchOk(urls[i])).text();
      const d = parseDeck(new DOMParser().parseFromString(html, 'text/html'), urls[i]);
      decks.push(d);
      log(`(${i + 1}/${urls.length}) ${d.name}`);
    } catch (e) {
      failed.push({ url: urls[i], error: String(e) });
      console.warn(`(${i + 1}/${urls.length}) FAILED ${urls[i]}`, e);
    }
  }

  // ---------- 3) remember + download ----------
  try { localStorage.setItem(LS_KEY, JSON.stringify([...known, ...decks.map((d) => d.id)])); } catch {}
  const out = { format: 'masterrank-scrape/1', scrapedAt: new Date().toISOString(), source: location.href, failed, decks };
  const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `masterrank-new-${out.scrapedAt.slice(0, 10)}.json`;
  document.body.appendChild(link); link.click(); link.remove();
  window.masterRankNew = out;
  log(`Done: ${decks.length} new decks, ${failed.length} failed → ${link.download}`);
})();
