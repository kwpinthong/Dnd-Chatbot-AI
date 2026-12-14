# ส่งต่องาน: นำชุดภาพ Core เข้า Isekai Chronicles

วันที่ 2026-12-13 งานนี้ Nok สั่งในโปรเจกต์ Idle Restaurant โดยเข้าผิดโปรเจกต์ ให้ทำต่อในโปรเจกต์ DnD / Isekai Chronicles

## สิ่งที่ Nok สั่ง

1. ใช้ asset ใน `ชุด Core (ไฟล์อ้างอิงอยู่ที่ docs/design/ui-v1/core/)` ทั้งหมด และปรับ UI ให้ตรงกับต้นแบบในชุดนั้น
2. ของที่ Core ไม่มี ให้ปรับให้เข้ากับ Core
3. ใช้ Scenario สร้างภาพได้

## สถานะ

- Branch: `feat/core-art-reskin` แตกจาก `auto/B-086` (50efb76) อยู่ในเครื่อง ALittleBBLAPTOP เท่านั้น **ยังไม่ push ยังไม่มี PR ยังไม่ merge** รอ Nok ตอบ
- งานทั้งหมดอยู่ใน branch นี้ ไม่ได้แก้ branch อื่น และไม่ได้แตะการ์ดในบอร์ด

## สิ่งที่เปลี่ยน

| ส่วน | รายละเอียด | ไฟล์หลัก |
|---|---|---|
| ธีม | เขียวเข้ม ครีม ทอง แทนสีน้ำเงิน หัวเรื่องใช้ Georgia + Noto Serif Thai เนื้อความยังเป็น Anuphan | `apps/web/src/tokens.css`, `play/chat/chat.css`, `play/chat/art.css` |
| ฉากหน้าเล่น | ภาพสถานที่ตามช่วงเวลา + NPC + ป้ายชื่อทอง หลังบทสนทนา (มือถือเป็นแถบด้านบน) | `play/chat/SceneStage.tsx` |
| NPC | 15 ชุด ชุดละ 4 สีหน้า server ส่ง `art: 'npc-NN'` สีหน้าเลือกที่เว็บจากข้อมูลที่ผู้เล่นเห็นอยู่แล้ว ร่างพัฒนา 13-15 ส่งให้เฉพาะผู้เล่นที่ปลดแล้ว | `apps/server/src/companions/npc-art.ts`, `play/npc-art.ts`, `packages/protocol/src/{visibility,companion,room}.ts` |
| ไอเทม | 28 ไอคอนของ Core + 16 ไอคอนที่วาดเพิ่ม ไอเทมในเกมมีภาพครบ 18 ชิ้น จับคู่ด้วยชื่อ | `assets/items/`, `assets/items-index.json`, `ui/gen-art.ts` |
| สถานที่ | 12 ที่ใช้ภาพ Core โบสถ์เก่า (temple) ย่านชุมชน ใต้โบสถ์ วาดใหม่ | `assets/illustrations/place-*`, `assets/place-cards/` |
| ปรับสีจากภาพเดิม (ไม่ได้วาดใหม่) | แผนที่ ภาพหน้าแรก อากาศ avatar ผู้เล่น สกิล สถานะ กรอบ ปุ่ม | `assets/` |

Core ไม่มีช่วงเช้าและเย็นของที่ในร่ม 6 ที่ (clinic, dawn-church, library, manor, inn, theater) จึงปรับแสงจากภาพกลางวันและกลางคืนของ Core เอง

## ภาพที่สร้างด้วย Scenario (2026-12-13)

Default Project, GPT Image 2.5 Sunburst, อ้างอิงภาพ Core ใช้ไป 95 CU

| ภาพ | Asset |
|---|---|
| แผ่นไอคอนไอเทม 16 ชิ้น | `asset_7dJbZ22UCGmCyWHfn4n4SE1x` |
| โบสถ์เก่า กลางวัน (solarion) | `asset_NGYd5PLF5J45TXXzLSVW5NPj` |
| โบสถ์เก่า กลางคืน (noctherion) | `asset_aqVaghUjUDdEby94MYwFYcmo` |
| โบสถ์เก่า เย็น (hesperion) | `asset_MjUyYW7Jv8QqySE2SJJqLWSB` |
| โบสถ์เก่า เช้ามืด (eosoria) | `asset_tHsAAiSs44cHnf8Q2MAP5o8b` |
| ย่านชุมชน | `asset_CawAQdnS1PnyfM7uT21jgeMe` |
| ใต้โบสถ์ | `asset_uUHxCQGMRVET2RE8EEafmzMD` |

วิธีทำที่ได้ผล: ส่งภาพ Core เป็นตัวอย่างสไตล์ วาดไอคอนรวมแผ่นเดียวบนพื้นใสแล้วตัด (16 CU ต่อ 16 ชิ้น) ฉากหลายช่วงเวลาวาดกลางวันก่อน แล้วใช้ภาพนั้นเป็นต้นแบบของช่วงอื่น บัญชีนี้รันพร้อมกันได้ 2 งาน

## ผลตรวจ

- `pnpm build` และ `pnpm -r typecheck` ผ่าน
- `pnpm e2e` ผ่าน 15/15
- `pnpm test` รอบสุดท้ายผ่าน 3,434 ไม่ผ่าน 1: `apps/server/test/day-change-latency.test.ts` C1 ได้ 18.5 วินาที เกณฑ์ 18 รันแยก 3 ครั้งผ่านหมด รอบก่อนหน้าเคยไม่ผ่านที่ `apps/web/test/Isk201.test.tsx` C1 ซึ่งรันแยกผ่านเช่นกัน ทั้งสองข้อน่าจะมาจากเครื่องทำงานหนัก แต่ยังไม่ได้พิสูจน์
- ดูภาพจริง 17 หน้า ทั้ง desktop และมือถือ
- `pnpm design` **ไม่ได้รัน** คาดว่าไม่ผ่าน เพราะภาพอ้างอิงยังเป็นสีน้ำเงิน

## เรื่องที่ยังค้าง

1. Nok ตัดสินใจ: push และ merge branch นี้หรือไม่
2. ปรับภาพดีไซน์อ้างอิง `docs/design/ui-v1/html` เป็นสี Core ก่อนทำงานในบอร์ดที่เทียบกับภาพนั้น (เช่น B-083 ถึง B-085)
3. ชุด Core ไม่มีไฟล์ license ต้องเช็กสิทธิ์ก่อนเผยแพร่ และเช็กเงื่อนไขเชิงพาณิชย์ของ Scenario ด้วย
4. ย่านชุมชนและใต้โบสถ์มีแค่ภาพการ์ด หน้าเล่นยังไม่มีฉากหลังของสองที่นี้ (ต้องมี `place-<id>-<ช่วง>.webp`)
5. ภาพร่างพัฒนา 13-15 อยู่ในไฟล์เว็บ ชื่อเป็นตัวเลขล้วน คนที่เปิดดูไฟล์ยังเห็นภาพได้
6. ไอคอน Core 28 ชิ้นส่วนใหญ่เป็นของไอเทมที่เกมยังไม่มี จะขึ้นเองเมื่อเพิ่มไอเทมชื่อตรงกับใน `items-index.json`
7. ไม่ได้นำ engine JS (v1.3.4 ถึง v1.3.6) ในชุด Core มาใช้ เพราะเป็นกติกาคนละชุดกับเกมปัจจุบัน
8. ฟอนต์ Noto Serif Thai ในชุดมีแค่ตัวปกติ ตัวหนาเป็นแบบที่เบราว์เซอร์สร้างให้

## ลิงก์

- ตัวอย่างชุด Core ก่อนนำเข้า (ส่วนตัว เปิดได้เฉพาะ Nok): https://claude.ai/artifact/138zp5iVYHBoyUeR5LjksD
- ที่มาของภาพแต่ละชุด: `CREDITS.md` ในแต่ละโฟลเดอร์ของ `apps/web/src/assets`
