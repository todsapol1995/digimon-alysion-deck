// Writes the deck report markdown. Usage: node report.js <projectDir> <outFile>
const fs = require("fs"), path = require("path");
const [P, OUT] = process.argv.slice(2);
const C = JSON.parse(fs.readFileSync(path.join(P, "data/cards.json")));
const COLL = JSON.parse(fs.readFileSync(path.join(P, "data/collection.json")));
const DECKS = require("./decks.js");
const price = COLL.craftCost;
const TH = { Red: "แดง", Blue: "ฟ้า", Yellow: "เหลือง", Green: "เขียว", Black: "ดำ", Purple: "ม่วง" };
const NOTES = {
  Red: {
    plan: "สาย ALYSION ที่นิยมสุดของสีแดง: Gemmon SD1-02 (ค้นการ์ด ALYSION จาก 5 ใบบน) → Liskmon → Reptilimon SD1-04 (ตีแล้วลบตัว ≤4000) → Rubeusdramon SD1-05 ×4 (Piercing + วิวัฒน์แล้วลบตัว ≤6000) ปิดด้วย Omnimon. หัวใจคือ Kanata Hondo ×4: ตั้ง memory เป็น 3 ทุกเทิร์น และเพิ่มเพดานการลบของตัว ALYSION +2000 (Reptilimon ลบได้ ≤6000, Rubeusdramon ≤8000; Tokomon/Gemmon BD1 ที่อยู่ใต้การ์ดเพิ่มอีก +1000). Agumon BT1-010 ค้น Kanata, Burning Drive ให้ตัว ALYSION ตีตัวที่ยังไม่นอนได้ → ไล่ลบบอร์ดทุกเทิร์น. Omnimon ×2 (ใบที่ 2 จาก BD-01 2026-12-02, ใส่ 69% ของสาย), Burning Drive ×4 (ใบที่ 4 แทน Volcanic Flare 1 ใบ — 2026-11-30 ตามสถิติรวม Alysion + ทัวร์นาเมนต์), Gaia Force ×3 (ลบตัวไหนก็ได้ 1 ตัว) / Gravity Crush ช่วยคุมจังหวะ, DarkTyrannomon ×3 (Lv4 DP สูง วิวัฒน์ 0 — 2026-12-02 ลดจาก 4 ให้ Liskmon BD1-003 ใบที่ 2 ซึ่งใส่ 63% ของสาย; เดิมใบที่ 4 แทน Growlmon BT2-013, 2026-11-30 ตามสถิติรวม Alysion + ทัวร์นาเมนต์: ใส่ 4 ใบเป็นหลัก), Monodramon ×2 เติม Lv.3 วิวัฒน์ 0 (ใบที่ 2 แทน Agumon BT3-007 1 ใบ) (2026-12-08: Agunimon BT4-011 ×2 แทน Agumon BT3-007 — Lv4 วิวัฒน์บน Tamer แดงได้, สาย Rubeusdramon ใส่ 65% ใบละ 2) (2026-12-04 ปรับตามสถิติ Master Rank: Lavogaritamon 3→2 + Volcanicdramon BT2-018 ×1 — Lv6 ลงแล้วลบตัวคู่แข่ง ≤4000 DP ทั้งหมด, เด็ค Master Rank แดงใส่ 52%) (2026-12-09 BD-01: Gemmon BD1-002 ใบที่ 3 (97% ของสาย) แทน WarGreymon BT1-025 → Lv3 ครบ 12; Kanata Hondo BD1-010 ×1 (89%: ได้ memory ต้นเทิร์น + ALYSION แดง +1000 DP) แทน Volcanic Flare — ยังมีตัวลบ Trident Revolver + Volcanicdramon) (2026-12-12 BD-04: RizeGreymon BT4-017 ใบที่ 2 (★ Tamer-focused: ตีแล้ว −2000 DP ตัวคู่แข่งเมื่อมี Tamer, ใส่ 45% ของสาย ส่วนใหญ่ 2 ใบ) แทน Lavogaritamon 1 (0%))",
    weak: "Rubeusdramon BD1-006 (ตัวที่มี Security A. +1) ยังไม่มี — ใช้ SD1-05 อย่างเดียวจึงตีทีละ 1 ใบ (+Piercing); Kanata BD1-010 (memory +1 ตอนเริ่ม main) มี 2 ใส่ครบ 2 แล้ว (2026-12-31 แทน Volcanicdramon); ลบได้ไม่เกิน ~8000 DP — แพ้ตัวใหญ่ที่ DP สูงกว่า (ต้องพึ่ง Omnimon/Gaia Force)",
    ups: [["BD1-010", 2], ["BD1-005", 3], ["BD1-001", 3], ["BD1-006", 3]],
    upsNote: "ทุกใบเป็นซอง BD-01 และอยู่ใน 86–95% ของเด็ค Rubeusdramon ชุมชน — Kanata BD1-010 / Reptilimon / Tokomon ราคาใบละ 80 CP คุ้มที่สุด; Rubeusdramon BD1-006 ×3 (2,400 CP) คือส่วนที่แพงที่สุดในยอดนี้ ถ้ายังไม่คราฟจะเหลือ 840 CP",
  },
  Blue: {
    plan: "Yukinamon ตัวเต็มแบบเด็คชุมชน: ตัดการ์ดใต้ตัวคู่แข่งทุกจังหวะ — Renamon SD2-02 (ลงแล้วตัด 1 + inherit ตีแล้วตัด), Viximon SD2-01 (inherit ตีแล้วตัด), Sekkamon SD2-04 (วิวัฒน์แล้วตัด 2 + inherit ตีแล้ว unsuspend), Valner SD2-06 (ตั้ง memory 3 + พักตัวเพื่อตัด 1), Yukinamon BD2-005 (ตัด 3 + Blocker). จบด้วย Yukinamon SD2-05 ×4: ตีตัวที่ยังไม่นอนได้ และในการต่อสู้นับ 'จำนวนการ์ดใต้' แทน DP → ตัวคู่แข่งที่โดนตัดจนเหลือน้อยแพ้หมด. Renamon BD2-002 ค้นการ์ด ALYSION, Tenkomon SD2-03 จั่ว, Cocytus Breath ×1 เด้งตัวคู่แข่งขึ้นมือได้ทุกเลเวล. Gabumon ST2-03 ×1 (inherit: ตีแล้วตัดการ์ดใต้ตัว Lv.5 ลงมา) + Gomamon P-004 ×1 (inherit: ได้ memory เมื่อการ์ดใต้ตัวคู่แข่งโดนทิ้ง) ทำให้ตัวบนทุกตัวตัดได้อีกจังหวะ, Omnimon ×2 (ใบที่ 2 จาก BD-01 2026-12-02 แทน WereGarurumon ST2-08 — Omnimon ใส่ 55% ของเด็คฟ้า), Hammer Spark ×4 (+1 memory ฟรี, ★ ใส่ 79% ของสาย ส่วนใหญ่ 4 ใบ — ใบที่ 3–4 ได้เพิ่ม 2026-12-02 แทน Joe Kido และ Pale Death 1 ใบ) เร่งขึ้น Yukinamon เร็วขึ้น. BD-02 รอบ 2 (2026-12-02): Renamon BD2-002 ×4 แทน Gabumon ST2-03 1, Tenkomon BD2-003 ×4 แทน Lobomon 1, Valner BD2-008 ×3 แทน The Ray of Victory (ทั้ง 3 ใบใส่ 88–94% ของสาย). 2026-11-30 (เปิด BD-02): Viximon BD2-001 ×4 แทน SD2-01 2 ใบ (BD2 ใส่ 80% ของสาย), Tenkomon BD2-003 ×3 แทน Ikkakumon, Sekkamon BD2-004 ×4 แทน Gabumon ST2-03 1 ใบ (2026-12-08: Yukinamon BD2-005 ×2 — alysioncards เปลี่ยนเลข BD-02 (Yukinamon 007→005, Andromon 005→006, Myotismon 006→007) ทำให้ช่วง 12-04 เด็คนี้มี Myotismon หลุดเข้ามา 1 ใบ; ใส่ 79% ของสาย Yukinamon ใบละ 2) (2026-12-09 ตรวจการ์ดที่มีแต่ยังไม่ใส่: Cocytus Breath ×1 (เด้งตัวคู่แข่งขึ้นมือได้ทุกเลเวล = รับมือบอส, ใส่ 66%) แทน Pale Death; Gomamon P-004 ×1 แทน Gabumon ST2-03 1)",
    weak: "Lv.4 10 ใบ (Lobomon 2 — วิวัฒน์บน Tamer สีฟ้าได้ด้วย); เจอเด็คที่ลงตัวไม่มีการ์ดใต้เยอะๆ (เช่น rookie rush) แผนตัดการ์ดใต้จะทำอะไรไม่ได้ ต้องพึ่ง Pale Death (เหลือ 1 ใบ) / Yukinamon ตีตรง",
    ups: [["BD2-005", 1]],
    upsNote: "การ์ดซอง BD-02 ของสาย Yukinamon ครบ 4 เกือบหมดแล้ว (2026-12-02). Hammer Spark ครบ 4 แล้ว (2026-12-02). เหลือ Yukinamon BD2-005 ใบที่ 4 (800 CP)",
  },
  Yellow: {
    plan: "คอนโทรลลด DP: แทบทุกตัวมีเอฟเฟกต์ −DP ตอนลง/วิวัฒน์ (Angewomon ×3 ให้ Security A. −1, WarGrowlmon ×2 Digi-Burst −4000, Mistymon 2×−3000, SlashAngemon −8000, WarGrowlmon Digi-Burst −4000) + option Eden's Javelin ×3 (จั่ว 1 + −1000 ต่อการ์ดในมือ; ใบที่ 2 แทน Symphony No.1 — 2026-11-30 ตามสถิติรวม Alysion + ทัวร์นาเมนต์, ใบที่ 3 จาก BD-02 แทน GeoGreymon 1 ใบ). Magnadramon ×3 (ใบที่ 3 แทน Kentaurosmon ใบสุดท้าย 2026-12-30 — สาย Magnadramon ใส่ 99%) และ Salamon/Magnadramon/Tactical Retreat ช่วยเติม security เมื่อโดนกดดัน. Kari Kamiya ให้ memory เมื่อ security เหลือ ≤3, T.K. Takaishi ×2 (ใบที่ 2 แทน Purge Shine 1 ใบ 2026-12-21; ได้จาก BD-01 2026-12-02 แทน Tactical Retreat!; ใส่ 94% ของเด็คเหลือง). ใหม่จาก BD-04: Purge Shine ×2 (คู่แข่งทั้งกระดาน −3000 — กวาด Lv.3/Lv.4), Tai Kamiya (+1000 DP ทุกตัวเมื่อ security ≤3 และได้ memory เมื่อลบด้วย DP 0). Piddomon ×3 (★ Blocker วิวัฒน์ 1, ใส่ 43% ของเด็คเหลือง ส่วนใหญ่ 4 ใบ — ใบที่ 2–3 จาก BD-04 2026-12-02 แทน Angemon / Meicoomon), Antylamon (★ วิวัฒน์ถูกต่อจาก Turuiemon), Magnadramon ×2 (ใบที่ 2 จาก BD-02 2026-12-02 แทน ShineGreymon — สาย Magnadramon ใส่ 100%), Blinding Ray (ทิ้ง security 1 ใบ ได้ 2 memory — ใส่ 71% ของเด็ค Master Rank เหลือง). BushiAgumon ×3 (Rush ตีได้ทันทีที่ลง, ใส่ 56% ของสายที่เทียบ ส่วนใหญ่ 4 ใบ — ใบที่ 3 จาก BD-04 2026-12-02 แทน Tinkermon). Salamon BT2-034 ×4 (★ ใส่ 76% ของเด็คเหลือง — ใบที่ 3–4 จาก BD-02 แทน Kudamon ×2 ที่แทบไม่มีใครใส่: ตายแล้วเติม security). Lucemon ×1 (ใส่ 92% ของ archetype ที่เทียบ) เป็นตัวปลายเกม — ลงถูกเมื่อ trash ≥10 ซึ่งเด็คนี้ถึงช้า อย่าเก็บไว้ในมือแรกถ้าไม่มี Lv.3 ตัวอื่น (mulligan) (2026-12-04 ปรับตามสถิติ Master Rank: Code Cracking → Blinding Ray ×1 — ใส่ 71% ของเด็ค Master Rank เหลือง) (2026-12-08: Blinding Ray ×2 แทน GeoGreymon BT2-035 1 ใบ — ไกด์ Staple บอกใส่เต็มจำนวน, สาย WarGreymon ใส่ 88%) (2026-12-08 ปรับสัดส่วน: Blast Fire เหลือ 1 → Piddomon ใบที่ 4 — Blocker ราคาวิวัฒน์ถูก ใส่ 99% ในสาย WarGreymon) (2026-12-09 BD-03: Turuiemon ครบ 4 (94% ของสาย WarGreymon) แทน GeoGreymon 1, Salamon BT3-033 ใบที่ 2 (51%) แทน Agumon BT2-033 1) (2026-12-09 BD-01: Tsukaimon BT1-045 ใบที่ 2 (58% ของสาย WarGreymon) แทน Agumon BT2-033 ใบสุดท้าย) (2026-12-09 ตรวจการ์ดที่มีแต่ยังไม่ใส่: ไข่ Upamon ×2 + Koromon ×2 + Cupimon ×1 (เดิม Cupimon 4 — สาย WarGreymon ใส่ Koromon 85%/Upamon 80%), WarGrowlmon ใบที่ 2 (58%) แทน MagnaAngemon 1, Labramon ×1 (จั่วเมื่อลบด้วย DP เป็น 0) แทน Blast Fire) (2026-12-10 BD-04: Chaosmon: Valdur Arm ×1 (Lv7 วิวัฒน์จาก Lv6 เหลือง/เขียว: ตอนวิวัฒน์ −7000 DP 2 ครั้ง, ตายแล้วได้ 3 memory — สาย WarGreymon ใส่ 89%) แทน Kentaurosmon 1)",
    weak: "Tamer สีเหลืองมี Kari ×2 + Tai ×1 + T.K. ×3 → RizeGreymon/ShineGreymon ใช้ความสามารถได้ไม่เต็ม ; แรงบุกช้า ถ้าคู่แข่งบุกเร็วมาก security จะหมดก่อนตั้งตัว",
    ups: [["BT1-087", 1], ["BT2-039", 1], ["BT1-107", 3], ["BT3-003", 1]],
    upsNote: "T.K. Takaishi ใส่ 100% ในเด็คเหลืองชุมชน (memory + ค้น security) — มีแล้ว 2 คราฟอีก 2, Magnadramon มี 3 แล้ว คราฟอีก 1 ให้ครบ 4, Holy Wave / Upamon ราคาถูก. Lucemon ใบที่ 2 ค่อยคราฟเมื่อเด็คนี้เติม trash ได้เร็วขึ้น. จุดอ่อนจากการจำลอง: Lv3 ราคาลง 4–5 (Salamon/BushiAgumon) ทำให้เทิร์นแรกๆ ติดขัดบ่อยกว่าสีอื่น (~1.9 เทิร์น/เกม) — T.K. ช่วยเรื่อง memory ได้ตรงจุด",
  },
  Green: {
    plan: "ล็อกบอร์ดด้วยการ suspend: Kuwagamon / Puppet Pummel / Flower Cannon / Tentomon (inherit) ทำให้ตัวคู่แข่งนอนอยู่ → Lillymon / Puppetmon ห้าม unsuspend → Terrors Cluster ส่งตัวที่นอนอยู่ลงใต้เด็ค. ตัวบุก Kabuterimon / Gargomon ได้ +1000 DP ต่อตัวคู่แข่งที่นอนอยู่, HerculesKabuterimon ×2 มี Piercing + unsuspend ได้ (BD-01 2026-12-02: Rosemon ใบที่ 2 แทน Herc 1, Goblimon ใบที่ 3 แทน Kokuwamon 1). Palmon ค้น Lv4 จาก 3 ใบบน. Leomon BD4-004 (inherit: ตายแล้วคู่แข่ง unsuspend ไม่ได้ = ล็อกต่อ) + GrapLeomon BD4-005 (ใส่ 40% ของเด็คเขียว, ชื่อ Leomon ต่อกับ GrapLeomon BT4-057 ×3) — เป็นทางไปสาย Leomon BD-04. Yoshino Fujieda (ใส่ 75% ของสาย Rosemon) คืน Digi-Egg จาก trash,  Goblimon ×2 (ใบที่ 2 แทน Aruraumon — 2026-11-30 ตามสถิติรวม Alysion + ทัวร์นาเมนต์). Terriermon ×2 (ใหม่ 2026-11-28; ใส่ 33% ของเด็คเขียว ส่วนใหญ่ 2 ใบ): ตราบที่อยู่บนบอร์ด คู่แข่งได้ memory จากอย่างอื่นนอกจาก Tamer ไม่ได้ — ตัด memory จาก inherit/Option ของคู่แข่ง. Argomon Digi-Egg ×4 + Argomon Lv3 ×4 (BD-02 2026-11-30: ใส่ 100%/85% ของสายที่เทียบ — แทน Frimon 1, Budmon 1, Lalamon 2). ใหม่จาก BD-04: Lalamon ×2 (inherit ของสาย Rosemon) + Lilamon ×2 (Digi-Burst suspend / ตีแล้ว suspend เพิ่มเมื่อมี Tamer) (2026-12-09 BD-03: Blossomon ×1 (★ Digisorption −3 ลดค่าวิวัฒน์, ใส่ 67% ของเด็คเขียว) แทน GrapLeomon BT4-057 1 ใบ) (2026-12-09 BD-01: Flower Cannon ×1 (suspend 1 ตัว ราคา 2, ใส่ 65% ของสาย) แทน Cherry Blast 1) (2026-12-09 ตรวจการ์ดที่มีแต่ยังไม่ใส่: Vegiemon ใบที่ 4 (63%) แทน Dokugumon, Palmon BT1-067 ×1 (41%) แทน Cherry Blast)",
    weak: "Tamer มี Mimi ×2 (ใบที่ 2 แทน HerculesKabuterimon 2026-12-31), Ken/Yoshino อย่างละใบ; Rosemon มี 2 ใบ; ไม่มีการลบตัวตรงๆ เลย (พึ่งการ suspend + ตีทะลุ) — แพ้ Blocker หนาๆ (สีดำ)",
    ups: [["BT1-089", 2], ["ST4-14", 3], ["ST4-15", 3], ["BD1-009", 1]],
    upsNote: "Mimi Tachikawa ใส่ 89–100% (memory + ฟักไข่), Izzy ST4-14 ได้ memory ทุกครั้งที่คู่แข่ง suspend — เข้ากับแผนนี้มาก. อยากได้แรงขึ้น: Rosemon +1 (800 CP), Lilamon ใบที่ 3 (800 CP)",
  },
  Black: {
    plan: "กำแพง Blocker: ตัว Blocker เต็มทุกเลเวล (Pteromon, Gotsumon, Galemon ×4, Guardromon 7000, Andromon ×3, Machinedramon (Blocker + ลงแล้ว De-Digivolve 2 ตัวคู่แข่ง 2 ตัว — ใหม่จาก BD-02),  BryweLudramon ×1 inherit Blocker, Millenniummon ×1 ปิดเกม: ส่งตัวคู่แข่งลงใต้เด็ค) + Shoto Kazama ได้ memory เมื่อมี Blocker, Izzy Izumi (★) ได้ memory/ค้นการ์ดในเด็คดำล้วน. Numemon (★ วิวัฒน์ 1), Final Zubagon Punch ×2 (+3000 DP จนจบเทิร์นคู่แข่ง ถ้าถึง 16000 ได้ Blocker เพิ่ม — ใส่ 56% ของสาย Zephagamon). BD-03 2026-12-02: Pteromon ×2 / Galemon ×3 / Shoto Kazama ×3 (สาย Zephagamon ใส่ 90–100%) แทน Commandramon 1, Sealsdramon 1, Greymon 1, Black Gale Armor 1, Guardromon ×4 / Hagurumon ×1. BD-02: Andromon BT2-061 ×1 (Blocker 7000, ใส่ 44% ของเด็คดำ) แทน MetalGreymon 1 + Andromon BD2-006 1, Machinedramon + WarGreymon ใบที่ 2 แทน BanchoGolemon ×2. ฝั่งบุกใช้ MetalGreymon BT2-063 ×2 (Reboot, inherit Security A. +1) / GrandGalemon / Zephagamon และ Beast Cyclone ×2 (★ ใบที่ 2 ได้ 2026-11-29 แทน Psychemon 1 ใบ) เพิ่ม Security A. +1 ให้ทุก Blocker/Reboot. ลบตัวด้วย Andromon BD2-006 ×3 (วิวัฒน์แล้วลบตัวคู่แข่ง; ใส่ 45% ของสาย — BD-02 2026-12-02 แทน MetalGreymon 1 + Andromon BT2-061 1). Breath of the Gods ×1 ให้ตัวเรา Reboot + ส่งกลับมือแทนโดนลบ (2026-12-20 แทน Infinity Cannon) (2026-12-04: เอา WarGreymon BT2-065 ×2 ออก (เด็ค Master Rank ดำไม่ใส่เลย) → Andromon BT2-061 เป็น ×3 — แก้ Lv5/Lv6 ให้ตรงสัดส่วน) (2026-12-08 ปรับสัดส่วน: Lv5 เกิน → ตัด WereGarurumon: Sagittarius + MetalGreymon 1 ใบ (ใส่แค่ 10% ในสาย Zephagamon) ใส่ Izzy Izumi ใบที่ 2 + Hagurumon ใบที่ 4 แทน) (2026-12-09 BD-03: Pteromon ครบ 4 (ใส่ 97% ของสาย) แทน Hagurumon 2 ใบ; Craniamon BT3-075 ×1 (Blocker + ตัว Blocker ของเราไม่โดนลบจากเอฟเฟกต์คู่แข่ง, ใส่ 82% ของสาย Zephagamon) แทน MetalGreymon) (2026-12-09 BD-02: Millenniummon ×1 (เด็คสาย Zephagamon ใส่ 44%, วิวัฒน์จาก Lv6 ดำได้) แทน BryweLudramon 1 ใบ (0% ในสาย)) (2026-12-09 ตรวจการ์ดที่มีแต่ยังไม่ใส่: Gotsumon ใบที่ 4 (72%) แทน Commandramon, Andromon BD2-006 ใบที่ 4 (66%) แทน Hagurumon 1, Final Zubagon Punch ×2 (56%) แทน Black Wind Armor ×2)",
    weak: "Zephagamon มี 1 ใบ (เด็คชุมชนใส่ 3–4), GrandGalemon 2 → ใช้สาย ALYSION ได้ยังไม่เต็ม; Blocker หลายตัวโจมตีไม่ได้/เสีย memory ตอนตี → เกมยาว ปิดช้า",
    ups: [["BD3-005", 1], ["BD3-007", 3]],
    upsNote: "การ์ดชุด BD-03 สาย Zephagamon ใส่ 76–94% ของเด็คดำชุมชน; ในยอดนี้รวม Zephagamon ×3 (2,400 CP) ซึ่งเป็นตัวที่เปลี่ยนเด็คนี้เป็นเด็ค meta ได้เลย (ได้ Pteromon/Galemon/Shoto เพิ่มจาก BD-03 2026-12-02, Galemon ครบ 4 แล้ว 2026-12-21, Pteromon ครบ 4 + Craniamon 2026-12-09 แล้ว)",
  },
  Purple: {
    plan: "สาย MetalGarurumon ม่วง (สายนิยมสุดของสีม่วง: ทัวร์นาเมนต์ + Alysion; เปลี่ยนจากสาย Myotismon/Beelzemon 2026-11-30 เมื่อได้ MetalGarurumon P-027 ×4). บอส MetalGarurumon P-027 ×4 (วิวัฒน์จาก Lv5 ม่วง 3 memory): Digi-Burst 2 = ใช้ Option ม่วงราคา ≤7 ในมือฟรี → Trump Sword (ลบตัวที่ยังไม่นอน รวมบอส Lv6), Nail Bone (เรียก Lv3 + Lv4 จาก trash) โดยไม่เสีย memory. Dracmon ST6-04 ×2 ลงแล้วคืน Option ราคา 1 หรือ 7 จาก trash ขึ้นมือ = Trump Sword / Nail Bone / Death Claw วนใช้ได้เรื่อยๆ. Nail Bone ×4 (ใส่ 86% ของสาย) เติมบอร์ดจาก trash, security ก็เรียก Lv4 ลงมา. ทางขึ้น: Gabumon BT2-069 ×4 (ตายแล้วจั่ว 2 ทิ้ง 1) / Candlemon ×2 (2026-12-01: Lv3 ราคา 2 DP 3000 ใส่ 70% ของสาย แทน Gabumon ST6-03 ×2) / Meramon ×3 → SkullMeramon ×2 → MetalGarurumon; Devimon BT2-074 ×4 (Retaliation; ใบที่ 4 แทน Vilemon 2026-12-01) + Devimon ST6-08 ×3 (Blocker) กันหน้า, Gazimon ×2 กันคู่แข่งเพิ่ม memory, Tapirmon ×3 ตายแล้วจั่ว (ใส่ 89% ของสาย). Lv5 LadyDevimon ×4 (จั่ว 2 ทิ้ง 2 + inherit ใช้ Option แล้วลบ Lv3), Myotismon BT2-075 ×2 (วิวัฒน์แค่ 2), SkullMeramon. Vilemon ×2 (Blocker Lv4 ใส่ 62% ของสาย), Millenniummon ×2 ปิดเกม. Matt Ishida ×3 ตั้ง memory เป็น 3 ทุกเทิร์น + ดึงการ์ดม่วง/Option กลับจาก trash. Death Claw ×2 สละตัวเราเพื่อลบ Lv4 ลงมา (2026-12-04 ปรับตามสถิติ Master Rank: (เดิม) Dark Retribution BD4-010 — ลบตัว Lv5 ลงไป ใส่ 75% ของเด็ค Master Rank ม่วง; ลด Garurumon ST6-06 4→3, Candlemon 2→1) (2026-12-08: ได้การ์ดเพิ่ม → Meramon ×2 แทน Garurumon ST6-06 2 ใบ (Meramon ★ วิวัฒน์ถูก ใส่ 61% ของสาย vs Garurumon 8%), LadyDevimon ใบที่ 3 แทน WereGarurumon ST6-11 1 ใบ (72% vs 10%)) (2026-12-09 BD-03: Meramon ใบที่ 3 แทน Garurumon ST6-06, SkullMeramon ใบที่ 2 แทน WereGarurumon ST6-11 — ทั้งคู่ใส่ 53–61% ของสาย vs 8–10%) (2026-12-09 BD-02: ได้ Millenniummon ใบที่ 2 → ×2 (ใส่ 77% ของสาย) แทน MetalGarurumon BT2-081) (2026-12-09 ตรวจการ์ดที่มีแต่ยังไม่ใส่: Vilemon ×2 แทน Anubismon ×2 (62% vs 32%), Nail Bone ใบที่ 4 แทน Dark Retribution 1) (2026-12-09 ได้ Hell's Gate ×2 → ใส่ ×2 (ลบ Lv6+, ใช้ฟรีผ่าน Digi-Burst ของ MetalGarurumon) แทน Dark Retribution 1 + Death Claw 1)",
    weak: "ตัวลบมี Hell's Gate ×2 (Lv6+) + Trump Sword ×2 เท่านั้น ไม่มีตัวลบราคาถูกสำหรับ Lv ต่ำ; Meramon มี 4 แต่ใส่ 3 (ช่อง Lv4 เต็ม 12); ถ้า MetalGarurumon ไม่มา Lv5 ส่วนใหญ่ไม่มีความสามารถ → เกมช้า. สายเดิม Beelzemon (มี ×3 + Impmon ×4) ยังจัดได้ถ้าอยากเล่นแบบลบตัว Lv4 ตอนวิวัฒน์",
    ups: [["BT2-078", 1]],
    upsNote: "การ์ดหลักของสายครบแล้ว (Hell's Gate ×2 / Meramon ครบ 4 — 2026-12-09). เหลือ WereGarurumon BT2-078 (47% ของสาย, 40 CP). Mimi Tachikawa BT3-096 (มี 3) ยังไม่ใส่เพราะ Tamer+Option เต็ม 12",
  },
};
const kind = (c) => c.type === "Digi-Egg" ? "Digi-Egg" : c.type === "Digimon" ? "Lv." + c.level : c.type;
const order = (c) => c.type === "Digi-Egg" ? 0 : c.type === "Digimon" ? c.level : c.type === "Tamer" ? 8 : 9;
let md = `# เด็คแนะนำจากการ์ดที่มี (${COLL.updatedAt})\n\n`;
md += `ใช้เฉพาะการ์ดใน \`data/collection.json\` ทุกเด็คตรวจด้วยสคริปต์แล้ว: main 50 ใบพอดี, Digi-Egg ≤ 5, รหัสละ ≤ 4 ใบ, ไม่เกินจำนวนที่มี, เคารพการจำกัดการ์ดของเกม (\`data/restrictions.json\` — ตอนนี้จำกัด 1 ใบ: Argomon BT2-047, Hidden Potential Discovered!).\n`;
md += `อ้างอิงเด็คชุมชนจาก alysioncards.com (ตัดเด็คซ้ำแล้ว) + อ่าน effect ทุกใบ. การ์ดสี White มีแค่ 3 ใบ ทำเด็คเองไม่ได้ จึงเอา Omnimon ไปใส่เด็คแดง และ Millenniummon ไปใส่เด็คม่วง\n\n`;
md += `> หมายเหตุ: การ์ดรหัส ST/SD ในรายการ "คราฟเพิ่ม" มาจาก Starter/Structure Deck — ยังไม่รู้ว่าในเกมคราฟได้หรือไม่ (ราคาคิดตาม rarity)\n\n`;
for (const [col, d] of Object.entries(DECKS)) {
  const N = NOTES[col];
  md += `## ${TH[col]} — ${d.name}\n\n`;
  const rows = [...Object.entries(d.egg), ...Object.entries(d.main)].sort((a, b) => order(C[a[0]]) - order(C[b[0]]) || a[0].localeCompare(b[0]));
  md += `| ใบ | รหัส | ชื่อ | ประเภท | Rarity |\n|---|---|---|---|---|\n`;
  for (const [id, n] of rows) md += `| ${n} | ${id} | ${C[id].name} | ${kind(C[id])} | ${C[id].rarity} |\n`;
  const sh = {}; for (const [id, n] of rows) { const k = kind(C[id]); sh[k] = (sh[k] || 0) + n; }
  md += `\n**สัดส่วน:** ${Object.entries(sh).map(([k, v]) => `${k} ${v}`).join(" · ")}\n\n`;
  md += `**แผนการเล่น:** ${N.plan}\n\n**จุดอ่อน:** ${N.weak}\n\n`;
  let cp = 0, coin = 0;
  md += `**คราฟเพิ่ม (คุ้มสุด):**\n\n`;
  for (const [id, n] of N.ups) {
    const c = C[id], v = (price[c.rarity] || 0) * n, isCoin = c.rarity === "P";
    // "craft n more" must still make sense with the current collection (e.g. card already crafted → stale suggestion)
    const lim = c.restriction ? 1 : 4;
    if ((COLL.cards[id] || 0) + n > lim) console.warn(`WARN ${col}: คราฟเพิ่ม ${id} ${c.name} ×${n} แต่มีแล้ว ${COLL.cards[id] || 0} (เกิน ${lim}) — แก้ ups/upsNote ใน NOTES`);
    isCoin ? (coin += v) : (cp += v);
    md += `- ${n}× ${id} ${c.name} (${c.rarity}) — ${v.toLocaleString()} ${isCoin ? "coin" : "CP"}\n`;
  }
  md += `- **รวม ${cp.toLocaleString()} CP${coin ? ` · ${coin.toLocaleString()} coin` : ""}** — ${N.upsNote}\n\n`;
}
fs.writeFileSync(OUT, md);
// Same decks for the website's "เด็คแนะนำ" tab
// collectionSnapshot = owned cards the decks were last built from, so the page can show cards gained since.
// It only moves forward for colours passed with --accept=Purple,Red (or --accept=all) — i.e. colours you actually
// re-checked. Running without --accept keeps the old snapshot, so new cards stay flagged.
const acceptArg = (process.argv.find((a) => a.startsWith("--accept=")) || "").slice(9);
const accept = new Set(acceptArg.split(",").filter(Boolean));
const recFile = path.join(P, "data", "recommended.json");
let snapshot = {};
try { snapshot = JSON.parse(fs.readFileSync(recFile)).collectionSnapshot || {}; } catch {}
let builtAt = null;
try { builtAt = JSON.parse(fs.readFileSync(recFile)).builtAt; } catch {}
if (accept.size) {
  const cols = (id) => String(C[id]?.color || "").split("/");
  const ok = (id) => accept.has("all") || cols(id).some((c) => accept.has(c));
  const next = {};
  for (const id of new Set([...Object.keys(snapshot), ...Object.keys(COLL.cards)])) {
    const v = ok(id) ? COLL.cards[id] : snapshot[id];
    if (v) next[id] = v;
  }
  snapshot = next;
  builtAt = new Date().toISOString().slice(0, 10);
}
const json = { builtAt, collectionSnapshot: snapshot,
  decks: Object.entries(DECKS).map(([color, d]) => ({ color, name: d.name, arch: d.arch, egg: d.egg, main: d.main, ...NOTES[color] })) };
fs.writeFileSync(recFile, JSON.stringify(json, null, 1));
if (!accept.size) console.log("snapshot unchanged (pass --accept=<Color,...|all> after re-checking those colours)");
console.log("written", OUT, md.length);
