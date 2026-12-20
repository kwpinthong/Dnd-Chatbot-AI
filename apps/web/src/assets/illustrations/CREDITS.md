# Credits: illustrations

| ไฟล์ | ที่มา | สิทธิ์ |
|---|---|---|
| `home-keyart.webp` | สร้างด้วย Scenario (model GPT Image 2.5 Sunburst) โดย Nok 2026-11-22, asset `asset_X8gct5mePnpcvaJMstPWABZK` | ภาพที่ Nok สร้างเองบนบัญชี Scenario ของตัวเอง — ตรวจเงื่อนไขการใช้เชิงพาณิชย์ของแพ็กเกจก่อนเผยแพร่ |

ไอคอนใน `../icons/action-*.svg`, `../icons/status-*.svg` และ `../ornaments/*.svg` วาดใหม่สำหรับโปรเจกต์นี้ (Claude, 2026-11-22) ใช้ได้ไม่มีเงื่อนไข
| `weather-{clear,rain,fog,dark-night,disaster}.webp` | Scenario asset_VrBt7ji6W2zX8HYUM4epkeHC (GPT Image 2.5 Sunburst) 2026-11-22, 160px บนพื้น navy | ภาพอากาศบนนาฬิกา / แท็บสถานที่ ใช้ `alt` เป็นคำ (แดดจ้า, ฝนตก, หมอกจัด, คืนเดือนมืด, ภัยพิบัติ) |
| `place-<id>-<phase>.webp` × 52 (13 สถานที่ × 4 ช่วง: eosoria / solarion / hesperion / noctherion, 800px) | Nok สร้างเอง (Scenario) 2026-11-22 ต้นฉบับ PNG อยู่ใน `assets/place/<PHASE>/` (gitignore) ชื่อไฟล์ใช้ id ใน `scenario-default.ts` (church→temple, coast→sea, hospital→clinic, inn-guild→inn, mayor-manor→manor, military-camp→barracks, royal-library→library, farm→farmland) ยังไม่มี: church-crypt, community, astral-rift |
| `map-city-day.webp`, `map-city-night.webp` | Scenario GPT Image 2.5 Sunburst 2026-12-06 จาก ref Pinterest กลุ่ม M (DnD city map) ที่ Nok เลือก ต้นฉบับ 2K: asset_dKqB58HXLt63znaEoAhFitdm (กลางวัน), asset_io6jzJ5JgjGwqbhDDuAPWvKe (กลางคืน ทำจากภาพกลางวัน ผังเดียวกัน) ไฟล์ใน repo ย่อเหลือ 1024×640 | Nok สร้างเองบนบัญชี Scenario |
| `hero-char.webp` | Scenario 2026-12-06 ref ตัวละครที่ Nok เลือก (E3 E4 E6 D4) | Nok สร้างเองบนบัญชี Scenario |

## 2026-12-13 ชุด Core

- `place-<id>-<ช่วง>.webp` 12 ที่: ชุด Core จาก Nok (2026-12-13, `isekai-chronicles-ui-v01`) ในชุดไม่มีไฟล์ license แนบมา แทนภาพเดิม ช่วงที่ Core ไม่มีอบแสงจากภาพช่วงอื่นของ Core ที่เดียวกัน
- `place-temple-<ช่วง>.webp`: Nok สร้างเองบนบัญชี Scenario 2026-12-13 (GPT Image 2.5 Sunburst, ref = ภาพเดิม + ฉากชุด Core) solarion `asset_NGYd5PLF5J45TXXzLSVW5NPj`, noctherion `asset_aqVaghUjUDdEby94MYwFYcmo`, hesperion `asset_MjUyYW7Jv8QqySE2SJJqLWSB`, eosoria `asset_tHsAAiSs44cHnf8Q2MAP5o8b`
- ภาพอื่นในโฟลเดอร์นี้ (map-city-*, hero-char, weather-*): แหล่งเดิมตามตารางข้างบน ปรับสีให้เข้ากับ Core

## 2026-12-15 หน้าแรก E1 (ISK-207)

- `home-keyart.webp`: แทนด้วยไฟล์เดียวกับบอร์ด `docs/design/ui-v1/html/img/keyart.webp` (ภาพ keyart ที่ปรับสี Core แล้ว ตัวละครยืนขวา) ที่มาและสิทธิ์ตามแถว `home-keyart.webp` ข้างบน
