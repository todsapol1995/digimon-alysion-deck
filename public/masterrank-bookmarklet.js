// "👑 อัปเดต Master Rank" bookmarklet — runs on the digimoncard.io Master Rank page in the user's own browser.
// The web app turns this file into a javascript: link (filling in its own URL as APP); the user drags it
// to the bookmarks bar once. Clicking it:
//   1. reads the deck numbers we already have (published masterrank.json; else this browser's own list)
//   2. reads only the NEW decks from this page (Load More pages + each deck page, 1.5 s apart)
//   3. shows a "ส่งเข้าเว็บแอป" button; clicking it opens the web app with the decks in the URL #fragment
//      (fragments never reach a server), where the owner confirms and the app commits data/masterrank.json.
// Window messaging is not used: digimoncard.io may send Cross-Origin-Opener-Policy, which cuts the link
// between the two tabs. No token or other secret is ever on this page.
(async () => {
  const APP = "__APP__";
  const DELAY_MS = 1500;
  const LS_KEY = "alysion.masterrank.known";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  if (location.hostname !== "digimoncard.io" || !document.querySelector('a[href*="/deck/"]')) {
    alert("เปิดหน้า Master Rank ของ digimoncard.io ก่อน แล้วค่อยกดปุ่มนี้\nhttps://digimoncard.io/category/format/alysion/master-rank");
    return;
  }
  // Small status panel on this page
  document.getElementById("alysion-mr")?.remove();
  const box = document.createElement("div");
  box.id = "alysion-mr";
  box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:340px;padding:12px 14px;border-radius:10px;" +
    "background:#1b1430;border:1px solid #d9b8ff;color:#eee;font:13px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px #0008";
  box.innerHTML = '<b>👑 อัปเดต Master Rank</b><div data-s style="margin-top:6px">กำลังเริ่ม…</div><div data-a style="margin-top:8px"></div>';
  document.body.appendChild(box);
  const status = (t) => (box.querySelector("[data-s]").textContent = t);
  const actions = box.querySelector("[data-a]");

  // ---------- helpers (same parsing as tools/masterrank-scrape.js) ----------
  const decodeEntities = (s) => { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; };
  const parseJsonAttr = (raw) => {
    if (raw == null || raw === "") return null;
    let s = raw;
    for (let i = 0; i < 3; i++) { try { return JSON.parse(s); } catch { s = decodeEntities(s); } }
    return null;
  };
  const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : null);
  const deckNumOf = (url) => Number((url.match(/-(\d+)$/) || [])[1]) || null;
  const count = (list) => (list || []).reduce((m, id) => ((m[id] = (m[id] || 0) + 1), m), {});
  const fetchOk = async (url, opts = {}) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await fetch(url, { credentials: "include", ...opts });
      if (res.ok) return res;
      await sleep(DELAY_MS * attempt * 2);
    }
    throw new Error("Failed: " + url);
  };

  try {
    // ---------- 1) decks we already have ----------
    const known = new Set();
    try {
      const pub = await (await fetch(new URL("data/masterrank.json", APP).toString(), { cache: "no-store" })).json();
      (pub.decks || []).forEach((d) => known.add(Number(d.id)));
    } catch {}
    try { JSON.parse(localStorage.getItem(LS_KEY) || "[]").forEach((n) => known.add(Number(n))); } catch {}

    // ---------- 2) new deck URLs, newest first; stop at the first listing page with nothing new ----------
    const urls = [], seen = new Set();
    const addLinks = (root) => {
      let fresh = 0;
      root.querySelectorAll('a[href*="/deck/"]').forEach((a) => {
        const u = new URL(a.getAttribute("href"), location.origin);
        if (!/^\/deck\/[^/]+$/.test(u.pathname)) return;
        const url = u.origin + u.pathname, num = deckNumOf(url);
        if (!num || seen.has(num)) return;
        seen.add(num);
        if (!known.has(num)) { urls.push(url); fresh++; }
      });
      return fresh;
    };
    let fresh = addLinks(document);
    const btn = document.querySelector("[data-cursor-load-more]");
    let nextUrl = btn && btn.dataset.nextUrl;
    let adSlot = Number((btn && btn.dataset.adSlot) || 1);
    while (nextUrl && (fresh > 0 || known.size === 0)) {
      status(`กำลังไล่รายการเด็ค… พบเด็คใหม่ ${urls.length}`);
      await sleep(DELAY_MS);
      const u = new URL(decodeEntities(nextUrl), location.origin);
      u.searchParams.set("ad_slot", String(adSlot++));
      const data = await (await fetchOk(u.toString(), { headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } })).json();
      const div = document.createElement("div");
      div.innerHTML = data.html || "";
      fresh = addLinks(div);
      nextUrl = data.hasMore && data.nextPageUrl ? data.nextPageUrl : null;
    }
    if (!urls.length) { status("ไม่มีเด็คใหม่ — ข้อมูลเป็นปัจจุบันแล้ว ✓"); setTimeout(() => box.remove(), 6000); return; }

    // ---------- 3) read each new deck page ----------
    const parseDeck = (doc, url) => {
      const el = doc.querySelector("[data-deck-data]");
      if (!el) throw new Error("No deck data on page");
      const a = (n) => el.getAttribute(n);
      const deck = parseJsonAttr(a("data-deck-data")) || {};
      const header = doc.querySelector(".deck-meta-header") || doc;
      const pilotEl = [...header.querySelectorAll("span.font-medium")].find((s) => /piloted by/i.test(s.parentElement?.textContent || ""));
      const season = (text(pilotEl?.parentElement) || "").match(/Season\s*(\d+)/i);
      const cp = (text(header) || "").match(/Synthesis:\s*([\d,]+)\s*CP/i);
      const dateText = [...doc.querySelectorAll("span")].map(text).find((t) => /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(t || ""));
      const date = dateText ? new Date(dateText + " UTC") : null;
      const colors = [...new Set([...header.querySelectorAll('a[href*="/category/format/"]')]
        .map((x) => x.getAttribute("href").split("/category/format/")[1]).filter((x) => x && !x.includes("/") && x !== "alysion"))];
      return {
        id: Number(a("data-deck-num")) || deckNumOf(url), name: a("data-deck-name") || text(doc.querySelector("h1")), url,
        pilot: text(pilotEl), season: season ? Number(season[1]) : null,
        date: date && !isNaN(date) ? date.toISOString().slice(0, 10) : null,
        code: text(header.querySelector("[data-alysion-code-value]")), cp: cp ? Number(cp[1].replace(/,/g, "")) : null, colors,
        main: count(deck.mainDeck), egg: count(deck.eggDeck), side: count(deck.sideDeck),
      };
    };
    const decks = [];
    let failed = 0;
    for (let i = 0; i < urls.length; i++) {
      status(`กำลังอ่านเด็คใหม่ ${i + 1}/${urls.length}`);
      try {
        if (i > 0) await sleep(DELAY_MS);
        const html = await (await fetchOk(urls[i])).text();
        decks.push(parseDeck(new DOMParser().parseFromString(html, "text/html"), urls[i]));
      } catch { failed++; }
    }
    try { localStorage.setItem(LS_KEY, JSON.stringify([...known, ...decks.map((d) => d.id)])); } catch {}

    // ---------- 4) hand over to the app (a click = a fresh user gesture, so the new tab is not blocked) ----------
    status(`ได้เด็คใหม่ ${decks.length} เด็ค${failed ? ` (อ่านไม่ได้ ${failed})` : ""}`);
    const data = { format: "masterrank-scrape/1", scrapedAt: new Date().toISOString(), decks };
    const send = document.createElement("a");
    send.href = APP + "#mr-import=" + encodeURIComponent(JSON.stringify(data));
    send.target = "_blank";
    send.rel = "noopener";
    send.textContent = `ส่งเข้าเว็บแอป (${decks.length} เด็ค) ↗`;
    send.style.cssText = "display:inline-block;padding:4px 10px;border-radius:6px;background:#d9b8ff;color:#1b1430;font-weight:700;text-decoration:none";
    send.onclick = () => setTimeout(() => status("ส่งแล้ว — ยืนยันการบันทึกในแท็บเว็บแอป"), 100);
    actions.appendChild(send);
  } catch (e) {
    status("ดึงข้อมูลไม่สำเร็จ: " + (e.message || e));
  }
})();
