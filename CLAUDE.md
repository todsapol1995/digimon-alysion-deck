# Alysion Deck Analyzer (local)

เว็บ local สำหรับวิเคราะห์เด็คการ์ดเกม **Digimon Alysion** โดยดึงข้อมูลจาก https://alysioncards.com
ผู้ใช้คุยภาษาไทย → ตอบเป็นภาษาไทย

## Working preferences (ผู้ใช้ขอไว้)
- **Auto-compact ที่ 50% ของ context** (เปลี่ยนจาก 40% เมื่อ 2026-11-27) — ตั้งไว้ใน `.claude/settings.local.json`
  (`env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE = "50"`) ถ้าไฟล์หายให้ตั้งใหม่ (มีผลกับ session ใหม่)
  - ผู้ใช้อยากให้ compact **หลังทำงานเสร็จ ไม่ใช่กลางงาน** — ตั้งค่าแบบ "รอให้งานจบ" ไม่ได้ (auto-compact ตัดตาม % เท่านั้น)
    ทางแก้ที่ตกลงไว้: **ก่อนเริ่มงานทุกครั้งให้ประเมินคร่าวๆ** ว่า context ใช้ไปเท่าไหร่ + งานจะกินเพิ่มแค่ไหน
    (อ่านไฟล์ใหญ่ เช่น app.js, หลายไฟล์, ทดสอบเบราว์เซอร์หลายรอบ, งานหลายขั้น)
    — **ถ้าอยู่ราว 35–40% แล้ว และงานนั้นมีโอกาสดันไปถึง 50% ในรอบเดียว → หยุดก่อนลงมือ**
    แล้วแนะนำให้ผู้ใช้พิมพ์ `/compact` (Claude สั่ง compact เองไม่ได้) จากนั้นค่อยเริ่มงาน; งานเล็กทำต่อได้เลย
    ถ้าโดน compact กลางงาน ให้ทำงานต่อจากสรุปจนจบ แล้วตรวจผลซ้ำ (เช่นเปิดหน้าเว็บเช็ก) ก่อนรายงาน
- ถ้าไม่เข้าใจสิ่งที่ผู้ใช้ขอ (เช่นภาพที่วงไว้) ให้ถามก่อนทำ
- ผู้ใช้ไม่อยากให้มีโปรแกรมรันค้างตอนไม่ได้ใช้ → **ห้ามตั้ง autostart ตอนเปิดเครื่อง** (เคยทำแล้วถูกขอให้เอาออก)

## Data source (public API, no login)
- `GET https://alysioncards.com/api/community/decks?page=N&limit=50` — limit สูงสุด 50, ดู `hasNext`
  - deck: `{ id, name, cards: { "<cardId>": copies }, publishedAt, updatedAt }`
- `GET https://alysioncards.com/api/cards` — การ์ดทั้งหมด (~630 ใบ)
- รูปการ์ด: `https://images.alysioncards.com/<cardImage>` เช่น `.../assets/images/cards/BT3-031.webp`
- ลิงก์เด็คต้นฉบับ: `https://alysioncards.com/decks?deck=<id>` (ไม่ใช่ `/decks/<id>` → 404)
- ไกด์ Staple: `https://alysioncards.com/guides/staple-cards-at-launch` (Next.js SSR — markdown อยู่ใน `self.__next_f.push` payload, ลิงก์การ์ดรูปแบบ `[Name](card:ID) note` ใต้หัวข้อ `## <Color>`)
- ซองในเกม (field `acquisition_info` ของ /api/cards): BD-01 New Evolution, BD-02 Ultimate Power, BD-03 Union Impact, BD-04 Great Legend, ST-1..ST-6 (มาจาก Starter Deck), SHOP, SD-1/2 — วิธีได้ ST/SHOP ในแอปยังไม่มีแหล่งยืนยัน (ณ 2026-11-27 เกมยังไม่เปิด)
- ไอคอนแอป: จาก App Store listing ของ DIGIMON ALYSION (iTunes Search API) เก็บที่ `assets/`

## Files
| File | หน้าที่ |
|---|---|
| `sync.mjs` | ดึงการ์ด + เด็คทั้งหมด → `data/cards.json`, `data/decks.json` (การ์ดเก็บ effect text, evo, DP, `pack` ฯลฯ ด้วย) + ไกด์ staple → `data/staples.json` (ถ้าดึงไกด์ไม่ได้จะเก็บไฟล์เดิมไว้ ไม่ทำให้ sync ล้ม) |
| `meta.mjs` | ดึงเด็คทัวร์นาเมนต์ TCG จาก digimonmeta.com → `data/metadecks.json` (เรียกจาก sync.mjs, วันละครั้ง, ล้มแล้วใช้ไฟล์เดิม) |
| `server.mjs` | Node http server (ไม่มี dependency) port 3000, serve `public/` + `/data/`, `POST /api/refresh?maxAge=<sec>` สั่ง sync, `PUT /api/collection` บันทึกการ์ดที่มี |
| `data/collection.json` | การ์ดที่ผู้ใช้มี (กรอกเอง/แก้ในแท็บ การ์ดของฉัน) — **อย่าลบ/เขียนทับ** |
| `public/index.html`, `app.js`, `style.css` | หน้าเว็บทั้งหมด (vanilla JS, คำนวณสถิติฝั่ง client) |
| `Open Deck Analyzer.vbs` | ตัวเปิดแบบกดเอง: ถ้า server ไม่รันจะเปิดแบบซ่อน (`--idle-exit=90`) แล้วเปิดเบราว์เซอร์ |
| `start-hidden.vbs`, `install-autostart.ps1` | ของเก่าสำหรับ autostart — **ตอนนี้ไม่ได้ติดตั้ง** (ผู้ใช้ไม่ต้องการ) |
| `assets/app-icon.ico/.png` | ไอคอน shortcut + favicon (`public/favicon.png`) |

Shortcut บน Desktop: `Deck Analyzer.lnk` → `wscript "Open Deck Analyzer.vbs"`, ไอคอน `assets/app-icon.ico`

## Running
- เปิด: ดับเบิลคลิก Deck Analyzer บน Desktop หรือ `node server.mjs` → http://localhost:3000
- Sync อัตโนมัติ: ตอน server start, ทุก 1 ชม., ทุกครั้งที่เปิด/รีเฟรชหน้า (throttle 60 วิ), ปุ่ม ↻ (บังคับ)
- `--idle-exit=<min>`: server ปิดตัวเองเมื่อไม่มี request (แท็บที่เปิดค้างจะ refresh ทุกชม. ทำให้ยังอยู่)
- **ถ้าแก้ `server.mjs` หรือ `sync.mjs` ต้อง restart server** (เคยเจอบั๊ก: server เก่าใช้ sync เก่าแล้วเขียนทับ cards.json จน effect หาย)
  - หยุด: `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? CommandLine -like '*server.mjs*' | % { Stop-Process -Id $_.ProcessId }`
- แก้แค่ `public/*` → รีเฟรชหน้าเว็บพอ (server ส่ง `Cache-Control: no-store`)

## Features (สถานะ ณ 2026-11-27)
- **Archetype detection**: `สีหลัก + Digimon Lv.6+ ตัวหลัก` (score = level + 1.5×copies; ถ้าเด็คไม่มี Lv.6+ เลย fallback เป็น Lv.5+; เดิมใช้ Lv.5+ เปลี่ยนตามที่ผู้ใช้ขอ 2026-11-27); สีหลัก = สีที่มีการ์ดมากสุด (ไม่นับ Digi-Egg)
  - รวมกลุ่มเล็ก (<3 เด็ค) เข้ากลุ่มใหญ่ถ้า Jaccard กับ core set ≥ 0.45 (toggle ได้)
  - เปลี่ยนชื่อ/รวมกลุ่มด้วย ✎ → เก็บใน localStorage `alysion.archAlias`
- **ตัดเด็คซ้ำ** (checkbox "นับเด็คที่ซ้ำกันทุกใบเป็น 1 เด็ค", ค่าเริ่มต้นเปิด, `alysion.dedupe`): เด็คที่การ์ด+จำนวนใบตรงกันทุกใบ → เก็บอันที่เผยแพร่ล่าสุด, ตาราง Decks แสดง `+N ซ้ำ`, summary แสดงจำนวนที่ตัดออก (ณ 2026-11-27: 206 → 164 เด็ค, 42 ซ้ำใน 28 กลุ่ม ส่วนใหญ่ชื่อเดียวกัน = อัปซ้ำ)
- **Core / Flex / Tech**: Core ≥ 80%, Flex ≥ 30% (ปรับ slider ได้) คิดเป็น % ของเด็คใน archetype
- แท็บ **Archetypes**: กดเปิดกลุ่ม → grid ภาพการ์ด 8 ใบ/แถว (4 ใบตอนจอแคบ, อ้างอิงหน้าเด็คเว็บหลัก) + สถิติใต้ภาพ; สลับเป็นรายการได้ (`alysion.archLayout`)
- แท็บ **สถิติตามสี**: สัดส่วนสี, archetype ในแต่ละสี %, การ์ดยอดนิยมของสี
- แท็บ **★ Staple**: การ์ดในไกด์ staple แยกตามซอง (BD-01..04, ST-1..6, SHOP) — แถบสัดส่วนซอง + ลิงก์กระโดดไปแต่ละซอง, แต่ละใบแสดง % เด็คชุมชนที่ใส่, ×ใบเฉลี่ย, เหตุผลจากไกด์ตามสี; filter สีกรองตามสีที่ไกด์จัดไว้, filter ประเภท/Level ใช้ได้
- แท็บ **Decks**: ตารางเด็ค กดดูรูปการ์ด + ลิงก์ต้นฉบับ
- แท็บ **การ์ดของฉัน** (เพิ่ม 2026-11-27): ข้อมูลจาก `data/collection.json` `{updatedAt, colorsEntered, cards:{id:copies}}`
  — sync ไม่แตะไฟล์นี้; หน้าเว็บบันทึกผ่าน `PUT /api/collection` (server validate แล้วเขียนไฟล์)
  - กรอกแล้ว **ครบทุกสี** (2026-11-27): Purple 92, Red 104, Blue 128, Yellow 91, Green 98, Black 118, White/หลายสี 3
    — รวม 333 แบบ 634 ใบ (ช่องในเกมที่นับได้ 374 ช่อง vs เกมบอก Collection Progress 373 — ต่าง 1 ช่อง ยังไม่รู้ว่าใบไหน)
    ถอดจาก screenshot หน้า Collection ในเกม; ใบรูปซ้ำ/alt art ต่าง rarity รวมเป็นรหัสเดียว;
    ชื่อซ้ำหลายรหัสแยกด้วย DP/cost/effect + **ลำดับในเกมเรียงตามซอง (BT4→BT3→BT2→BT1→BD/SD, egg ก่อน, option ท้ายซอง)** ช่วยระบุรหัส;
    screenshot ที่ส่งมามักซ้อนแถวกัน (scroll ทับ) ต้องตัดแถวซ้ำ; ตรวจยอดรวมใบกับ screenshot ทุกครั้ง
    ป้าย **NEW** ในภาพเปิดซอง: ขึ้นได้แม้มีการ์ดรหัสนั้นแล้ว ถ้าใบที่ได้เป็นแบบ**เรืองแสง** (ดูที่**ขอบการ์ดเป็นสีตามสีการ์ด** เช่นเขียว/ม่วง ไม่ใช่ขอบสีขาว — ไม่จำเป็นต้องมีแสงฟ้ารอบใบ) — นับรวมรหัสเดิมตามปกติ ไม่ใช่สัญญาณว่าคอลเลกชันผิด
  - **เก็บได้สูงสุด 4 ใบต่อรหัส** (ผู้ใช้แจ้ง 2026-12-13 — เกมเก็บแค่ 4): collection.json ตัดเหลือ 4 แล้ว (100 รหัส), ได้เพิ่มจากซองก็ไม่เกิน 4
    (`MAX_COPIES` ใน app.js, server.mjs clamp, ตอนเพิ่มจากภาพเปิดซองให้ใช้ min(เดิม+ได้, 4))
  - **ภาพเปิดซอง BD-05 → อัปเดตแค่ collection.json ไม่ต้องจัดเด็คแนะนำ** จนกว่าผู้ใช้จะสั่งให้อัปเดตเด็ค (ผู้ใช้แจ้ง 2026-12-23; ซองอื่นยังจัดเด็คตามปกติ)
  - ราคาที่ผู้ใช้กรอก (จากในเกม): C 40, U 80, R 200, SR 800, SEC 2400 (**CP** = สกุลคราฟ) · P = **coin** (คราฟไม่ได้ ต้องแลกร้านค้า)
    ตอนนี้ P ใช้ราคาเดียวทุกใบ (`COIN_RARITIES` ใน app.js) — ผู้ใช้บอกว่าถ้าอนาคตการ์ด P ราคาต่างกันจะมาบอกให้ปรับเป็นราคาต่อใบ
  - แถบ summary ด้านบน: ทุก chip ตัวกรอง (การ์ด/archetype/สี/ค้นหา/วัน/Staple/แสดงการ์ด) มี ✕ กดลบได้
  - สีที่ดู = สีที่เลือกใน filter ถ้าไม่เลือก = `colorsEntered`; กด + การ์ดสีใหม่ → สีนั้นถูกเพิ่มใน colorsEntered อัตโนมัติ
  - 3 มุมมอง (`alysion.collMode`): **เด็คที่ใกล้ต่อได้** (archetype: % ของ Core ครบตามจำนวนใบเฉลี่ย + เด็คดีสุด;
    **กดแถว archetype = กางในที่** (Core ที่ยังขาด + ทุกเด็คในกลุ่ม กดดูใบที่ขาดได้, จำแถวที่เปิดไว้ใน `collArchOpen`),
    ลิงก์เล็ก "Archetypes ↗" ในแถวเท่านั้นที่พาไปแท็บ Archetypes; เด็ค top 40 กดดูใบที่ขาด (`nearDeckRow`),
    บอกจำนวนใบที่เป็นสีที่ยังไม่กรอก) · **คอลเลกชัน / แก้จำนวน** (ทุกการ์ดของสีนั้น แยกซอง, ใบที่ไม่มีเป็นสีเทา, ปุ่ม +/−) ·
    **การ์ดที่ควรหาเพิ่ม** (ใส่ ≥Flex% หรือ ★ Staple แต่มี < จำนวนใบเฉลี่ยที่ใส่, สรุปว่าขาดกี่ใบต่อซอง)
  - **ราคา (CP + coin)**: ผู้ใช้กรอกราคาต่อ rarity (C/U/R/SR/SEC = CP, P = coin) เองในหน้าเว็บ — แสดงแยก "X CP · Y coin" → `collection.json` `craftCost`
    (อย่าเดาค่าใส่ให้) แสดงในตาราง archetype (คราฟ Core / เด็คถูกสุด), แต่ละเด็ค, ใต้การ์ดที่ขาด,
    หน้าควรหาเพิ่ม (รวม + ต่อซอง); เรียงได้ 4 แบบ `alysion.nearSort`: pct = % Core ครบ / best = % เด็คดีสุด (เด็คในกลุ่มที่มีการ์ดครบมากสุด — คอลัมน์อยู่ถัดจาก Core ครบ, ไม่ต้องตั้งราคาก็ใช้ได้) / craft = CP ทำ Core ครบ / cheap = CP เด็คถูกสุดในกลุ่ม; กาง archetype = Core ที่ขาด + "เด็คที่ทำให้ครบได้ถูกสุด" (แถบเขียว) + ทุกเด็ค; การ์ดสีที่ยังไม่กรอกไม่นับค่าคราฟ
- **Filter**: ชื่อเด็ค, การ์ด (หลายใบ, AND/OR, chip + Enter), สีหลัก, archetype, วันที่เผยแพร่, ประเภทการ์ด, Level
  - ประเภท/Level ซ่อนการ์ดที่แสดงเท่านั้น ไม่เปลี่ยน % และไม่กรองเด็ค
- **กล่องผลค้นหาการ์ด**: combo summary, แต่ละการ์ด → archetype ไหนใส่กี่ % (คิดจากเด็คทั้ง archetype), ปุ่ม ✕ ลบทีละใบ
- **Staple tags (★ สีทอง)**: การ์ดที่อยู่ในไกด์ staple (111 ใบ) มี ★ บนรูป/ชื่อ (hover = เหตุผลจากไกด์), popup มีกล่อง Staple + บรรทัด Pack, checkbox "เฉพาะการ์ด Staple" ในหมวดแสดงเฉพาะการ์ด (ซ่อนการ์ดอื่น ไม่เปลี่ยน %)
- **Hover** รูปการ์ด = ภาพขยาย, **คลิก** = popup ความสามารถ (effect/inherited/security…, keyword highlight) + ปุ่มเพิ่มในตัวกรอง
  - รูปที่มี `data-card` จะได้ behavior นี้อัตโนมัติ (event delegation ใน app.js)

## แหล่งข้อมูลเด็ค 2 เว็บ (เพิ่ม 2026-11-30)
- ปุ่มบนสุดของ Filter: **Alysion / Master Rank / digimonmeta** เลือกได้หลายอัน (`alysion.src`; ดูหัวข้อแหล่งเด็คที่ 3) — มีผลทุกแท็บที่ใช้เด็ค (Archetypes, สถิติ, Staple %, Decks, การ์ดของฉัน) ยกเว้นเด็คแนะนำ
- digimonmeta: หน้า https://digimonmeta.com/deck-list/ แยก ~38 หน้าตามยุคซอง; แต่ละแถวมีลิงก์ `deckinfo2?dn=&date=&cn=&au=&pl=&tn=&dg=4nBT1-001a…`
  - ซองในเกม BD-0N = BT N ของ TCG → เก็บเฉพาะหน้าที่ยุค (BT สูงสุดที่เด็คในหน้าใช้) ≤ BD ล่าสุด + `META_AHEAD` (3) — เกมออกซองใหม่แล้วขยายเอง
  - **BD ล่าสุด = ซองที่เปิดในเกมจริง** จาก `data/game.json` (`latestBD`, แก้มือ) — alysioncards ลงการ์ด BD-05 (122 ใบ) ไว้ก่อนเกมเปิด (เห็น 2026-12-13)
    ทำให้ "ปัจจุบัน" กลายเป็น BT5; `releasedBD()` ใน meta.mjs = latestBD + ซองใน `releases` ที่ถึงวันแล้ว (เวลาไทย)
    → **ใส่วันเปิดซองใหม่ใน `releases` ล่วงหน้าได้** (ตั้งไว้ BD-05 = 2026-12-23 ตามประกาศ; workflow รันทุกชม. → เปลี่ยนเองหลังเที่ยงคืน)
    · `sync.mjs` **ตัดการ์ดจากซอง BD-0N ที่ N > latestBD ออกจาก cards.json** (2026-12-13, ผู้ใช้ตกลง) → การ์ดพวกนี้ = "ไม่มีใน Alysion" ทุกที่
    (สถิติ, ตัวกรอง 100% Alysion, เครื่องมือจัดเด็ค, ป้าย "ใหม่" ในพรีวิว) จนกว่าจะแก้ game.json; เด็คชุมชนที่ลองจัดด้วยการ์ด BD-05 (9 เด็ค) จะเห็นการ์ดพวกนั้นเป็นกล่องเทา
  - ณ 2026-11-30: 2,456 เด็ค (ถึง BT7), ครบ 100% Alysion ~783 เด็ค
  - ลิงก์เด็ค = `https://digimonmeta.com/deck-list/deckinfo2/?<q>` (`q` = query string เดิมของแถว, เก็บใน metadecks.json; `FORMAT` ใน meta.mjs เปลี่ยนเมื่อ field เปลี่ยน → ดึงใหม่ทันที)
  - GitHub Actions: ดึงไฟล์ที่ deploy ไว้กลับมาก่อน (`curl …/data/metadecks.json`) แล้ว sync จะข้ามถ้ายังไม่ครบ 20 ชม. (`META_FORCE=1` บังคับ)
- ตัวกรองเด็ค digimonmeta: การ์ดที่ไม่มีใน Alysion (นับเป็นใบ: 0/≤4/≤8/≤12/≤20/ทั้งหมด, `alysion.metaMiss`), ใช้การ์ดถึงซอง
  (ยุคต่อเด็ค = BT สูงสุดในเด็ค; ปัจจุบัน/+1/+2/+3, `alysion.metaEra`), อันดับ (ทั้งหมด/1/Top2/Top4, `alysion.metaPlace`)
- การ์ดที่ไม่มีใน Alysion (`notInGame`) = กล่องลายเทา "ไม่มีใน Alysion", **ไม่นับในสถิติ/การแยก archetype/สีหลัก**; ตัดเด็คซ้ำใช้กับทั้ง 2 แหล่ง
- **เครื่องมือจัดเด็คใช้สถิติรวมทุกแหล่ง** (2026-11-30, ผู้ใช้ตกลง; เพิ่ม Master Rank 2026-12-04 ดูหัวข้อแหล่งเด็คที่ 3) ผ่าน `tools/pool.js` (build/score ใช้แล้ว; `--src=alysion|meta|both` ค่าเริ่ม both):
  เด็คทัวร์นาเมนต์เฉพาะที่การ์ดครบ 100% Alysion · น้ำหนัก อันดับ 1 = 1.0, Top 4 = 0.8, อื่น 0.6, เด็คชุมชน Alysion 0.7 ·
  การ์ดเฉพาะเกม (BD/SD) คิด % จากเด็ค Alysion เท่านั้น · จำนวนใบตัดตาม restriction ของเกม · แสดงในเครื่องมือเท่านั้น (ไม่แสดงในเว็บ)
- แท็บการ์ดของฉัน → เด็คที่ใกล้ต่อได้: กางเด็คแล้วมี "ดูการ์ดทั้งเด็ค (N ใบ)" (2026-12-04) — ทุกใบในเด็ค ป้าย มี/ใช้ (เขียว = ครบ, ส้ม = มีบางส่วน, แดง+ภาพจาง = ไม่มี), วาดตอนเปิดครั้งแรก (`.fulldeck` ใน `nearDeckRow`)
- แท็บการ์ดของฉัน → เด็คที่ใกล้ต่อได้: กางเด็คแล้วมี "✅ บันทึกการ์ดที่คราฟ/แลกมาแล้ว" (2026-12-30, `craftPicker` ใน app.js) — ใบที่ขาดมีปุ่ม −/+ (0..ขาด, ไม่เกิน 4)
  ทีละใบ รวม P, ปุ่มเลือกทั้งหมด/ล้าง, ยอด CP/coin ที่เลือก, กดบันทึกทีเดียว → setOwned + saveColl (ต้องโหมดแก้ไข) · เฉพาะเด็ค ไม่ทำที่ Core ของ archetype (ผู้ใช้เลือก)
- แท็บการ์ดของฉัน → เด็คที่ใกล้ต่อได้: กางเด็ค/archetype แล้วมี "ขาดแยกตามซอง" (ซอง ×ใบ · CP/coin) — `packBreakdown` ใน app.js

## แท็บ 🔮 พรีวิวซองถัดไป (เพิ่ม 2026-12-12)
- ดูสถิติเด็คทัวร์นาเมนต์ digimonmeta ของยุคหน้า (BT5/6/7 = ซองที่เกมยังไม่มี) — **ดูอย่างเดียว ไม่ใช้จัดเด็คแนะนำ** (ผู้ใช้ตกลง)
- ยุคต่อเด็ค = BT สูงสุดในเด็ค; ปุ่มยุคแสดงตั้งแต่ BD ล่าสุดขึ้นไป · ตัวกรองอันดับ ทั้งหมด/Top4/#1 · นับการ์ด**ทุกใบ** (รวมใบที่ยังไม่มีในเกม)
- Archetype = **ชื่อเด็คที่ผู้เล่นตั้ง** (ผู้ใช้เลือก) ผ่าน `pvArch`: ตัดคำสี/"deck", แปลงชื่อย่อ (`PV_ALIAS` เช่น lkm → LordKnightmon,
  omega → Omnimon) + เติม "mon" ถ้าตรงชื่อการ์ด, ไม่สนลำดับคำ; กลุ่ม < 3 เด็ครวมเป็น "อื่นๆ" — เจอชื่อที่ควรรวมกันให้เพิ่มใน `PV_ALIAS`
- ชื่อ+รูปการ์ดที่ไม่มีใน Alysion: `meta.mjs` `syncMetaCards` อ่านหน้ารายการการ์ดแต่ละซองของ digimonmeta (จาก /cards-2/, alt="Name (ID) - TCG Card")
  → `data/metacards.json` (ไม่ commit; deploy.yml ดึงไฟล์ที่ deploy ไว้กลับมาเหมือน metadecks) — ไม่มีสี/เลเวล
- ทดสอบ node fetch ใน cloud sandbox ต้องใช้ `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`

## แหล่งเด็คที่ 3: Master Rank จาก digimoncard.io (เพิ่ม 2026-12-04)
- https://digimoncard.io/category/format/alysion/master-rank → `data/masterrank.json` (**commit ลง repo**, ไม่อยู่ใน .gitignore, workflow ไม่เขียนทับ)
- เว็บนี้มี Cloudflare bot check + robots.txt ห้าม AI agent → **ดึงอัตโนมัติจาก GitHub Actions/Claude ไม่ได้ และห้ามทำตัวหลบ** — ผู้ใช้อัปเดตเอง (manual):
  1. เปิดหน้า Master Rank ในเบราว์เซอร์ → F12 Console → วาง `tools/masterrank-scrape.js` → ได้ไฟล์ `masterrank-new-<date>.json` (เฉพาะเด็คใหม่:
     เทียบเลขเด็คกับ masterrank.json ที่ deploy บน Pages + localStorage `alysion.masterrank.known`; หยุดไล่ Load More เมื่อหน้าไม่มีเด็คใหม่)
  2. `node tools/import-masterrank.mjs <ไฟล์>` → เพิ่มเฉพาะเลขเด็คที่ยังไม่มี (`--update` = เขียนทับ) แล้ว commit + push
  - **ทางลัด Bookmark (2026-12-07)**: Filter → "👑 อัปเดตเด็ค Master Rank" มีลิงก์ให้ลากไปแถบ Bookmark (`public/masterrank-bookmarklet.js`,
    app ใส่ URL ตัวเองแทน `"__APP__"` แล้วทำเป็น `javascript:` link). กดบนหน้า Master Rank → แผงมุมขวาล่างไล่เฉพาะเด็คใหม่ →
    ปุ่ม "ส่งเข้าเว็บแอป" เปิดเว็บแอปด้วย `#mr-import=<json>` → `mrImportReceiver` ใน app.js ตรวจข้อมูล (`mrValidDeck`) ลบ hash ออก
    แล้วรอผู้ใช้กด "บันทึก N เด็คขึ้น GitHub" (ต้องโหมดแก้ไข) → `mrSaveToGitHub` merge (`mrMerge` = กติกาเดียวกับ importer) + commit ผ่าน Contents API
    - **ไม่ใช้ postMessage/window.opener**: digimoncard.io อาจส่ง `Cross-Origin-Opener-Policy: same-origin` ซึ่งตัดการเชื่อมแท็บ
    - ลิงก์ข้อมูลใครก็สร้างได้ → ต้องตรวจทุก field + ต้องกดยืนยันก่อนบันทึกเสมอ; บน localhost ได้ปุ่มดาวน์โหลดไฟล์แทน (ใช้กับ importer)
    - แก้ bookmarklet แล้วผู้ใช้ต้องลากปุ่มไปวางใหม่ (โค้ดอยู่ใน bookmark)
    - **มือถือ (2026-12-29)**: ในกล่องเดียวกันมี "📱 ใช้ในมือถือ" + ปุ่ม `#mrCopyCode` คัดลอก `javascript:` ของปุ่ม 👑 ไปวางเป็น URL บุ๊กมาร์กเอง (iPhone Safari กดจาก Bookmarks; Android Chrome ต้องพิมพ์ชื่อบุ๊กมาร์กในช่อง URL) — **ใช้ได้บน iPhone แล้ว** (ผู้ใช้ทดสอบ 2026-12-29: +124 เด็ค); Android ยังไม่ได้ลอง
- เด็ค: `{ id (deck_num), name, url, pilot, season, date, code (Alysion deck code), cp (Synthesis CP), colors, cards (main+egg, รหัสแบบ alysioncards), egg: [ids], side, addedAt }`
- รหัสการ์ด digimoncard.io → alysioncards: `BD04-07` → `BD4-007`, `SD02-03` → `SD2-03` (`toAlysionId` ใน importer); ชื่อบางใบต่างกัน (SD1-07 = "Crimson Impale" vs "Burning Drive")
  - **alysioncards เปลี่ยนเลข BD-02 สามใบ** ให้ตรงกับเลขที่พิมพ์บนการ์ด (เห็นครั้งแรกราว 2026-12-04, ย้ายข้อมูล 2026-12-08):
    Yukinamon 007→**005**, Andromon 005→**006**, Myotismon 006→**007** — digimoncard.io ยังใช้เลขเดิม → `MR_RENUMBER`
    (import-masterrank.mjs + app.js) แปลงให้; collection.json / decks.js / masterrank.json ย้ายเป็นเลขใหม่แล้ว
    ถ้า digimoncard.io เปลี่ยนตามเมื่อไหร่ต้องลบ `MR_RENUMBER` (เช็ก: เด็คดำ Andromon ต้องได้ BD2-006)
    · `data/cards.json` ในเครื่องอาจเก่า (ไม่ commit) — รัน `node sync.mjs` ก่อนเชื่อชื่อการ์ดจากรหัส
- 178 เด็คแรก (2026-12-04) มาจาก export เก่าที่ไม่มีวันที่ (`date: null`)
- **ตัวกรองซีซัน (2026-12-29)**: Filter → ใต้ปุ่มแหล่งเด็ค มี select "ซีซัน Master Rank" (`#mrOpts`, โชว์เมื่อเปิด Master Rank) ค่าเริ่ม **ซีซันล่าสุด**
  (`alysion.mrSeason` = latest/all/<n>, กรองใน `buildPool`) มีผลทุกแท็บที่ใช้เด็ค · `tools/pool.js` ใช้ทุกซีซัน แต่ซีซันเก่าน้ำหนักลดครึ่งต่อซีซัน (ล่าสุด 1.3, ก่อนหน้า 0.65)
  · ณ 2026-12-29: 522 เด็ค (S1 412, S2 110)
- หน้าเว็บ (2026-12-04): ปุ่มแหล่งเด็ค **Alysion / Master Rank / digimonmeta เลือกได้หลายอัน** (toggle, ต้องเหลืออย่างน้อย 1) + ปุ่ม **ทั้งหมด**
  (ตอนเปิดทั้งหมดแล้วกดแหล่งเดียว = เหลือแหล่งนั้นแหล่งเดียว)
  - deploy.yml ใส่ `?v=<commit>` ให้ app.js/style.css ใน index.html — Pages cache 10 นาที เคยเจอ index.html ใหม่ + app.js เก่า → "undefined" + ปุ่ม Master Rank โชว์ 1140 เด็ค
  → `state.srcs` (Set) เก็บใน `alysion.src` เป็น "alysion,mr" (ค่าเก่า "both" = alysion+meta); `prepMR` ใน app.js, id = `"mr"+deck_num`,
  badge 👑 Master Rank (hover = season/pilot/deck code/CP), ลิงก์ = หน้าเด็ค digimoncard.io; ตัวกรอง digimonmeta โชว์เมื่อเปิด meta
- `tools/pool.js` ใช้ Master Rank แล้ว (2026-12-04, ผู้ใช้ตกลง): **น้ำหนัก 1.3 ต่อเด็ค สูงสุด** (ทัวร์ฯ #1 1.0 / Top4 0.8 / อื่น 0.6, ชุมชน Alysion 0.7); การ์ด BD/SD คิดจาก Alysion + Master Rank; `--src` ค่าเริ่ม `all` (`both` = Alysion+digimonmeta แบบเดิม, `mr`, `alysion,mr` ได้) — หมายเหตุ: Master Rank มีแค่ ~171 เด็ค น้ำหนักรวมยังน้อยกว่าทัวร์ฯ (~750 เด็ค)

## เด็คแนะนำจากการ์ดที่มี (ทำแล้ว 2026-11-27) → `เด็คแนะนำ.md`
- เด็คละสี 6 สี (White มี 3 ใบ: Omnimon ใส่เด็คแดง, Millenniummon ใส่เด็คม่วง) + แผนเล่น/จุดอ่อน/คราฟเพิ่ม (CP)
- กฎที่ยืนยันแล้ว: main 50 ใบพอดี, Digi-Egg ≤5, รหัสละ ≤4 (เด็คชุมชน 261 เด็คตรงตามนี้ทั้งหมด)
- **การจำกัดการ์ด = ตามเกม ไม่ใช่ตามเว็บ** (ผู้ใช้แจ้ง 2026-11-27): ตอนนี้จำกัด 1 ใบแค่ Argomon BT2-047 + Hidden Potential Discovered! BT3-103
  → เก็บใน `data/restrictions.json` (แก้มือ, sync ไม่เขียนทับ); `sync.mjs` ใช้ไฟล์นี้ตั้ง `restriction` ใน cards.json
  และเก็บค่าจากเว็บ (TCG กระดาษ เช่น Matt Ishida Banned) ไว้ที่ `restrictionTcg` เพื่ออ้างอิงเท่านั้น — ถ้าเกมเปลี่ยน แก้ไฟล์นี้แล้วกด ↻
- text การ์ด: `effect`, `digivolveEffect` (= inherited), `securityEffect`; มี Digimon Lv.7 (Omnimon, Millenniummon — สี White)
- แท็บ **เด็คแนะนำ** ในเว็บ (`renderRecommended` ใน app.js) อ่าน `data/recommended.json` — แสดงรูปการ์ด ×จำนวน, แผน/จุดอ่อน,
  การ์ดคราฟเพิ่ม + ราคา (ใช้ craftCost ปัจจุบัน), เตือนสีแดงถ้าแก้คอลเลกชันจนมีไม่พอ, ปุ่มคัดลอกรายการ, filter สีใช้ได้
- เครื่องมือใน `tools/` (รันจากโฟลเดอร์โปรเจกต์): `decks.js` = รายการเด็คที่จัดมือ (`node tools/decks.js .` ตรวจกฎ/จำนวน),
  `report.js` = เขียน `เด็คแนะนำ.md` + `data/recommended.json` (ข้อความแผน/จุดอ่อน/คราฟอยู่ใน NOTES), `upg.js` = หาการ์ดที่ขาดเทียบ archetype ชุมชน,
  `dump.js <สี>` = ตารางการ์ดที่มีพร้อม effect (ต้องรัน `build.js .` ก่อนเพื่อสร้าง analysis.json),
  `archlist.js . <Color> <Archetype> [minPct]` = รายการเฉลี่ยของ archetype ชุมชน (% ใส่, ×ใบ) เทียบจำนวนที่มี — ใช้ตอนได้การ์ดชุดใหญ่,
  `score.js . <Color>` = ตารางมูลค่าการ์ดที่มี (% ทั้งสี / % archetype / จำนวนใบนิยม / ★ Staple) ใช้เลือกตัด-เติม,
  `sim.js . [Color] [--n=4000]` = จำลองเล่นคนเดียว (goldfish, memory 3/เทิร์น, ไม่มีคู่แข่ง) วัดมือแรก/เทิร์นถึง Lv5-6/เทิร์นที่ทำอะไรไม่ได้/
  % ที่การ์ดมีเงื่อนไขใช้ได้ (`COND` ในไฟล์) — ใช้เทียบก่อน/หลังปรับเด็ค ไม่ใช่ win rate
  (2026-11-28: เอา Immortal Vampire ×2 ออกจากม่วง, Lucemon ออกจากเหลือง; Jack Raid คงไว้ ×3 ตามที่ผู้ใช้แย้ง — ตัวจำลองต้องนับ security ที่โดนตีลง trash ด้วย ไม่งั้นการ์ดสาย trash ดูแย่เกินจริง)
- เด็คแต่ละสีแยกกัน ใช้การ์ดใบเดียวกันซ้ำข้ามเด็คได้ (เช่น Omnimon 1 ใบอยู่ทั้งเด็คแดงและฟ้า)
- 2026-11-27: ผู้ใช้ได้ SD-1 (Rubeusdramon) + SD-2 (Yukinamon) ครบชุด ×4 → แดงเปลี่ยนเป็น Rubeusdramon, ฟ้าเป็น Yukinamon เต็ม
- ถ้าผู้ใช้อัปเดตการ์ดแล้วอยากได้เด็คใหม่ → ใช้ skill **`/rebuild-decks [สี]`** (`.claude/skills/rebuild-decks/SKILL.md` มีขั้นตอนครบ)
  - `recommended.json` เก็บ `builtAt` + `collectionSnapshot` (คอลเลกชันตอนจัด) → แท็บเด็คแนะนำแสดงกล่องสีส้ม
    "คอลเลกชันเปลี่ยนตั้งแต่จัดเด็คครั้งล่าสุด" พร้อมการ์ดที่ได้เพิ่ม/ลดลง; รัน report.js ใหม่แล้วกล่องจะหาย

## ออนไลน์ (GitHub Pages) — ใช้งานแล้ว 2026-11-27 → คู่มือ `ขึ้นเว็บออนไลน์.md`
- เว็บ: https://todsapol1995.github.io/digimon-alysion-deck/ · repo `todsapol1995/digimon-alysion-deck` (public, branch main)
- โฟลเดอร์นี้เป็น git repo แล้ว (identity = noreply ของผู้ใช้, ตั้งใน repo config) · Git ติดตั้งที่ `C:\Program Files\Git` —
  shell ของ Claude อาจยังไม่มีใน PATH: ใช้ `$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")` ก่อน
  · login เก็บใน Git Credential Manager แล้ว → `git push` จาก Claude ได้เลย
- `.github/workflows/deploy.yml`: ทุกชม. + ทุก push main + กดเอง → `node sync.mjs` แล้ว deploy `public/` + `data/*.json` ขึ้น Pages
  (cards.json/decks.json **ไม่ commit** — อยู่ใน .gitignore, สร้างใหม่ทุกรอบ)
- `app.js`: `ONLINE` = hostname ไม่ใช่ localhost (ทดสอบบนเครื่องด้วย `?static=1`); path ทั้งหมดเป็น relative (ใช้ใต้ `/<repo>/` ได้)
  - ไม่มี token → `body.readonly` ซ่อน +/− และช่องราคา; ปุ่ม 🔒 โหมดแก้ไข → ผู้ใช้วาง fine-grained token เอง (localStorage `alysion.ghToken`)
  - มี token → โหลด/บันทึก collection.json ผ่าน GitHub Contents API (commit ลง main → deploy ใหม่), ↻ = workflow_dispatch
  - Claude ห้ามเห็น/จัดการ token ของผู้ใช้
- ตัวจริงของ collection.json = บน GitHub เมื่อขึ้นออนไลน์แล้ว → `git pull` ก่อนแก้ในเครื่อง

## Notes
- การ์ดชื่อซ้ำหลายรหัส (เช่น Gabumon 5 แบบ) — ค้นด้วยชื่อ = นับทุกรหัส, ค้นด้วยรหัส = ใบเดียว
- ทดสอบหน้าเว็บด้วย built-in browser ที่ http://localhost:3000 (เดิมมี `.claude/launch.json` ชื่อ `deck-analyzer` แต่ไม่ถูกคัดลอกมาตอนย้ายโฟลเดอร์)
