# Core reference (หน้าเล่นแบบ Core)

- `isekai-chronicles-ui-v01.html` ต้นแบบ Core · `preview/{P1,P2,M1,M2}.png` ภาพที่ Nok อนุมัติ · `AUDIT.md` ผล audit
- `core_ref.py` สร้างบอร์ด `../html/UI-{P1,P2,M1,M2}.html` (ใช้ภาพที่ปรับสีแล้วจาก `apps/web/src/assets` + ฟอนต์ของ repo) ใช้ stdlib อย่างเดียว

สร้างใหม่ (รันที่ root ของ repo; เขียนทับ 4 ไฟล์ + คัดลอกรูปลง `html/img/`):

    python docs/design/ui-v1/core/core_ref.py docs/design/ui-v1/core/isekai-chronicles-ui-v01.html --repo apps/web/src/assets docs/design/ui-v1/html

วัด (ปุ่ม <44px, ตัวหนังสือ <12px, ความสูงหัว, เลื่อนแนวนอน) ต้องมี python `playwright` + Chrome:

    python docs/design/ui-v1/core/measure.py docs/design/ui-v1/html/UI-M1.html 390 844
    python docs/design/ui-v1/core/measure.py        # ทั้ง 4 บอร์ด (P ที่ 1366x900, M ที่ 390x844)

เทสต์ `apps/web/test/ISK-247-core-boards.test.ts` ตรวจเรื่องเดียวกันด้วย playwright ของ node และเขียนภาพคู่ที่ `docs/evidence/shots/ISK-247/`.
ภาพ `../img/{P1,P2,M1,M2}.webp` มาจาก screenshot ของบอร์ดเหล่านี้ (P 1366x900, M 390x844 @2x)
