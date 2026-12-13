# UI v1 mockup — HTML ต้นฉบับ

HTML ของทุกบอร์ดใน `../img/*.webp` สร้างจากตัวสร้าง mockup เดียวกัน (สไตล์ A · Amber Tide, Nok อนุมัติ 2026-12-06)
เปิดไฟล์ในเบราว์เซอร์เพื่อดูโครงหน้า ขนาด ระยะห่าง และ CSS จริงของดีไซน์ (`UI-P1.html` = ห้องเล่น, `UI-A2.html` = การใช้ AI ฯลฯ)

- ใช้เป็น **ดีไซน์อ้างอิง** ของ layout: จำนวนคอลัมน์ ความกว้าง ลำดับกล่อง หัวข้อ ปุ่ม ไม่ใช่โค้ดที่ copy ไปใช้ตรงๆ
- design คือเป้าที่ต้องตรง (ISK-195): ค่าสี ขนาด ระยะ ฟอนต์ ใน HTML นี้**ชนะ** `apps/web/src/tokens.css` — ถ้าต่างให้แก้/เพิ่ม token ให้ตรงกับ design
- ส่วนที่ต่างได้มีเฉพาะที่ Requirement ของ task เขียนไว้ใน 'ต่างจากดีไซน์ได้' นอกนั้นเทียบภาพด้วย `compareRegion` (`e2e/design/compare.ts`, `pnpm design`) ให้ผ่านเกณฑ์ ≤ 2% นอก mask
- เปิดด้วย `file://` ได้ตรงๆ (ตัว compare เปิดไฟล์ในโฟลเดอร์นี้ด้วยชื่อไฟล์ เช่น `UI-P1.html`)
- รูปใน `img/` เป็นสำเนาเฉพาะรูปที่บอร์ดใช้ (รูปเกมจริงอยู่ที่ `apps/web/src/assets`)
- **`UI-P1`, `UI-P2`, `UI-M1`, `UI-M2` เป็นแบบ Core** (สร้างโดย `../core/core_ref.py` จากต้นแบบ Core ใช้รูปที่ปรับสีแล้วใน repo และฟอนต์ Anuphan/Georgia+Noto Serif Thai) · ภาพที่ตรงกันคือ `../core/preview/*.png` · วิธีสร้างใหม่/วัด: `../core/README.md` · บอร์ดอื่นยังเป็นแบบเดิม
- บอร์ดมือถือ: `UI-M1.html`, `UI-M2.html`, `UI-M3.html` (390 px)

## ธีมสี Core ของบอร์ดอื่น (ISK-257)

บอร์ด 21 ใบ (E1–E9, G1–G2, A1–A6, M3, P3, P4, S1) เปลี่ยนจาก Amber Tide เป็นสี/ฟอนต์ของ `apps/web/src/tokens.css` (Core) · layout ข้อความ ขนาดเหมือนเดิม (วัดที่ `docs/evidence/shots/ISK-257/boxes.json`) · `UI-MAP7/MAP8` ยังไม่ปรับ (ISK-222)

| ตัวแปร | เก่า (Amber Tide) | ใหม่ (Core) | token ใน tokens.css |
|---|---|---|---|
| --bg | #0F1A2B | #101613 | --bg |
| --bg2 | #0B1422 | #0C110E | --page |
| --panel | #16243A | #161E19 | --panel |
| --panel2 | #1D2C45 | #202922 | --panel2 |
| --line | #2B3F5A | #39443A | --line |
| --line-strong | #4A6280 | #5C6A5A | --line-strong |
| --text | #E8EEF5 | #F3EAD8 | --text |
| --text-soft | (วนตัวเอง) | #D6D2BF | --text-soft |
| --muted | #9FB0C3 | #A9B0A0 | --muted |
| --accent | #3CCFC0 | #DBB780 | --accent |
| --accent-hover | #5BE0D3 | #EBCB95 | --accent-hover |
| --onacc | #0B1422 | #17150E | --on-accent |
| --hl | #F0B44C | #EBCB95 | --highlight |
| --hl-hi | #FFD58A | #EBCF98 | --plate-hi (ใกล้สุด) |
| --gold | #C9A45C | #B8935C | --ornament |
| --buff | #8FD18B | #9ACBA9 | --success |
| --debuff | #F4877A | #F0958A | --danger |
| --curse, --mind | #C3B1F5 | #CDB9E8 | --secret |
| --off | #F3A55B | #F0AA68 | --off |
| --def | #3CCFC0 | #8FCBD8 | --npc-2 (ใกล้สุด: Core ไม่มีสีป้องกัน; ไม่ใช้ทองเพื่อไม่ซ้ำกับ accent) |
| --own | #2E2A1C | #2B2718 | --own |
| --placeholder | #8597AC | #8F9787 | --placeholder |
| --disp | 'Trirong',serif | Georgia,'Noto Serif Thai','Trirong',serif | --font-display |

สีที่เขียนตรงใน CSS: rgba(11,20,34,a)→rgba(12,17,14,a) · rgba(6,11,20,a)→rgba(7,10,8,a) · rgba(22,36,58,a)→rgba(22,30,25,a) · rgba(15,26,43,a)→rgba(16,22,19,a) · rgba(240,180,76,a)→rgba(219,183,128,a) · rgba(60,207,192,a)→rgba(184,147,92,a) · rgba(0,0,0,a) คงเดิม

รูปใน `img/` ที่ขนาดเท่ากับเวอร์ชันปรับสีใน `apps/web/src/assets` (kit-*, hero-char, skill-*, status-*, avatar-03/04/06–09/11/12) copy ทับแล้ว · `keyart.webp` ไม่มีเวอร์ชันใหม่

Georgia กว้างกว่า Trirong เล็กน้อย จึงชดเชยตัวอักษรเฉพาะจุดให้กล่องตำแหน่งเดิม: `.brand` letter-spacing -.015em · UI-G1 h1 -.01em · UI-A4 h2 "Venom of Despair" -.019em · UI-E4 รหัส 7K2Q .2em→.25em · UI-G1/P3 ตัวเลขทอย "15 + 2 = 17" .0136em · `.rank` (ตัวอักษรแรงก์ใน UI-E6/P4) คงฟอนต์ Trirong เพราะความกว้างต่างตามตัวอักษรชดเชยด้วย letter-spacing เดียวไม่ได้ และกระทบกล่องข้างเคียงเกิน 1px
