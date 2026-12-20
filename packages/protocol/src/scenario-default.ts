import type { Weather } from '@isekai/rules';
import { Scenario, type Phase, type ScenarioInput } from './scenario.ts';

/**
 * ISK-239: one row of an NPC's schedule, moved from the sheet's NPC_Schedule tab (apps/server/assets/npc-schedule.json)
 * into the scenario. `condition` is the sheet's karma condition ('' = none).
 */
const at = (locationId: string, periods: Phase[], weathers: Weather[], note = '', condition = '') => ({ locationId, periods, weathers, note, condition });

/*
 * Default scenario "เมืองก่อนอุกกาบาต" (GEN-071). The sheet "Asset Isekai v1.0" is the source of truth
 * (Nok 2026-11-22): the timeline is its World_Timeline tab, the roster its NPC tab, and every place
 * is a row of its Location tab by name (Q-129). apps/server/test/scenario-sheet.test.ts checks this
 * file against the imported JSON in apps/server/assets, so a sheet change shows up as a failing test.
 * Social titles, origin weights and the Legendary still come from the GDD + GEN-042 Rules Spec.
 * Games without a Human GM use this template only (Q-028).
 *
 * PLACEHOLDER marks what the sheet does not give (ids, the town's name, where pocket escape lands).
 */
const template: ScenarioInput = {
  schemaVersion: 1,
  id: 'default',
  name: 'เมืองก่อนอุกกาบาต', // GEN-044 wireframe
  town: {
    name: 'เมืองก่อนอุกกาบาต', // PLACEHOLDER: the sheet names no town
    mood: 'เมืองแฟนตาซีที่ลัทธิค่อย ๆ แทรกซึม เหลือเวลา 12 วันก่อนอุกกาบาตหมูเด้งพุ่งชนโลก',
    taboos: [],
  },
  // Sheet Location tab, by Location_Name. `connects` = Connects_To (same-zone places plus the special links
  // โบสถ์ ↔ ชั้นใต้ดิน and หอสมุด ↔ มิติพิศวง; cross-zone travel follows System_Rules), `safety` = Safety,
  // `restQuality` = Rest_Quality (Q-161). The first place is where players start.
  locations: [
    {
      id: 'inn',
      dayNote: 'เช้า–บ่าย: ศูนย์รวมรับงานและฝึกฝน / ฝนตก: คนแน่นขนัดเหมาะฟังข่าวลือ',
      nightNote: 'ค่ำ: นักผจญภัยสังสรรค์และสร้างพันธมิตร',
      name: 'โรงเตี๊ยมและกิลด์นักเดินทาง',
      restQuality: 'good',
      safety: 'safe',
      connects: ['fountain', 'temple'],
      description: 'โซนใจกลางเมือง ที่พักและจุดรับงานของนักเดินทาง',
    },
    {
      id: 'fountain',
      dayNote: 'เช้า (แดดจ้า): คึกคักที่สุด จุดแจกขนมปังวันที่ 1 / บ่าย (ฝนตก): ร้างผู้คน เหลือคนเร่ร่อนหลบฝนใต้ซุ้มประตู',
      nightNote: 'ค่ำ: จุดนัดพบลับ',
      name: 'น้ำพุกลางเมือง',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['inn', 'temple', 'community'],
      description: 'โซนใจกลางเมือง ลานกลางแจ้งที่ชาวเมืองมารวมตัวกัน',
    },
    {
      id: 'temple',
      dayNote: 'เช้า (แดดจ้า): พิธีสวดเปิดสาธารณะ / บ่าย (ฝนตก): เปิดรับผู้บาดเจ็บ',
      nightNote: 'ค่ำ (คืนเดือนมืด): ปิดประตูใหญ่ เปิดทางลับลงแท่นพิธีใต้ดิน',
      name: 'โบสถ์',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['fountain', 'inn', 'church-crypt', 'community'],
      description: 'โซนใจกลางเมือง โบสถ์ของเมือง',
    },
    {
      id: 'church-crypt',
      dayNote: 'เช้า–บ่าย: เงียบร้าง ทางลับปิด',
      nightNote: 'ค่ำ (คืนเดือนมืด): ลัทธิเปิดทางลับและประกอบพิธีที่แท่นใต้ดิน',
      name: 'โบสถ์ (ชั้นใต้ดิน)',
      restQuality: 'poor',
      safety: 'restricted',
      connects: ['temple'],
      description: 'โซนใจกลางเมือง ชั้นใต้ดินของโบสถ์ เขตหวงห้าม',
    },
    {
      id: 'community',
      dayNote: 'เช้า–บ่าย (แดดจ้า): ชาวบ้านทำงานบ้านและค้าขายเล็กๆ / ฝนตก: ทุกคนอยู่ในบ้าน ตรอกร้าง / วันที่ 7: ชาวบ้านตื่นตระหนก ต้องการคนช่วยพาไปโบสถ์',
      nightNote: 'ค่ำ: ไฟตะเกียงตามหน้าต่าง ข่าวลือกระจายตามบ้าน',
      name: 'ย่านชุมชน',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['fountain', 'temple'],
      description: 'โซนใจกลางเมือง ย่านบ้านเรือนของชาวเมืองรอบโบสถ์ (Q-247)',
    },
    {
      id: 'forest',
      dayNote: 'เช้า (หมอกลงจัด): เสี่ยงหลงทาง (Stamina -5) / บ่าย (แดดจ้า): เก็บสมุนไพรและล่าสัตว์',
      nightNote: 'ค่ำหรือฝนตก: อันตรายสูงสุด สัตว์อสูรออกหากิน',
      name: 'ป่า',
      restQuality: 'poor',
      safety: 'danger',
      connects: ['farmland', 'theater', 'manor'],
      description: 'โซนป่าทิศตะวันออก',
    },
    {
      id: 'farmland',
      dayNote: 'เช้า–บ่าย (แดดจ้า): ชาวนาทำงานหนัก / ฝนตก: พื้นดินโคลนแฉะเดินทางลำบาก',
      nightNote: 'ค่ำ: เงียบสงัด ลัทธิลักลอบขนเสบียง',
      name: 'แปลงเกษตรกรรม',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['forest', 'theater', 'manor'],
      description: 'โซนป่าทิศตะวันออก',
    },
    {
      id: 'theater',
      dayNote: 'เช้า: ปิดทำการ / บ่าย (ฝนตก): ที่หลบฝนของเหล่าผู้ดี',
      nightNote: 'ค่ำ: เปิดการแสดงใหญ่ เต็มไปด้วยขุนนาง',
      name: 'โรงละคร',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['forest', 'farmland', 'manor'],
      description: 'โซนป่าทิศตะวันออก',
    },
    {
      id: 'manor',
      dayNote: 'เช้า–บ่าย: เปิดรับเรื่องร้องเรียนเฉพาะผู้มีใบเบิกทาง',
      nightNote: 'ค่ำ (ฝนตก/ลมแรง): ยามเฝ้าหละหลวมลง',
      name: 'เคหาสน์เจ้าเมือง',
      restQuality: 'normal',
      safety: 'restricted',
      connects: ['forest', 'farmland', 'theater'],
      description: 'โซนป่าทิศตะวันออก เขตหวงห้าม',
    },
    {
      id: 'market',
      dayNote: 'เช้า–บ่าย (แดดจ้า): ย่านการค้าปกติ',
      nightNote: 'ค่ำ: ตลาดมืดเปิดทำการ ต้องใช้รหัสผ่านหรือค่ากรรมติดลบจึงจะเข้าได้',
      name: 'ย่านการค้า-ตลาดมืด',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['barracks', 'sea'],
      description: 'โซนการค้าทิศตะวันตก ตลาดและตรอกหลังร้าน',
    },
    {
      id: 'barracks',
      dayNote: 'เช้า–บ่าย (แดดจ้า): ทหารฝึกซ้อมรบ / ฝนตก: ย้ายเข้าฝึกในโรงเรือน',
      nightNote: 'ค่ำ: เปลี่ยนเวรยาม',
      name: 'ค่ายทหารป้องกันเมือง',
      restQuality: 'normal',
      safety: 'restricted',
      connects: ['market', 'sea'],
      description: 'โซนการค้าทิศตะวันตก เขตหวงห้าม',
    },
    {
      id: 'sea',
      dayNote: 'เช้า (แดดจ้า): เรือประมงเทียบท่า / บ่าย (ลมแรง/หมอกลง): คลื่นลมแปรปรวน',
      nightNote: 'ค่ำ (คืนเดือนมืด): ลัทธิแอบใช้เรือเล็กขนเครื่องสังเวย',
      name: 'ทะเล',
      restQuality: 'poor',
      safety: 'danger',
      connects: ['market', 'barracks'],
      description: 'โซนการค้าทิศตะวันตก ชายฝั่งและหน้าผาหิน',
    },
    {
      id: 'dawn-church',
      dayNote: 'เช้าตรู่ (แดดจ้า): แสงแรกส่องแท่นบูชา เพิ่มพลังสาย Good และ Neutral / บ่าย: เงียบสงบ',
      nightNote: 'ค่ำ (คืนฟ้าโปร่ง): หอดูดาวเปิดใช้งาน',
      name: 'โบสถ์แห่งรุ่งอรุณ',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['clinic', 'library'],
      description: 'โซนที่ราบทิศเหนือ',
    },
    {
      id: 'clinic',
      dayNote: 'เช้า–บ่าย: เปิดรักษาผู้ป่วยทั่วไป / ฝนตกหรือวันที่ 5–7: ผู้บาดเจ็บล้นโรงพยาบาล',
      nightNote: 'ค่ำ: เวรเฝ้าไข้',
      name: 'สถานพยาบาลกลาง',
      restQuality: 'excellent',
      safety: 'safe',
      connects: ['dawn-church', 'library'],
      description: 'โซนที่ราบทิศเหนือ ที่รักษาคนเจ็บของเมือง',
    },
    {
      id: 'library',
      dayNote: 'เช้า–บ่าย (แดดจ้า): เปิดให้ประชาชนค้นคว้าทั่วไป / ฝนตก: บรรยากาศเงียบสงัดเหมาะอ่านตำราลึก',
      nightNote: 'คืนฟ้าโปร่ง: หอดูดาวชั้นบนเปิดรับแสงดาว',
      name: 'หอสมุดหลวง',
      restQuality: 'normal',
      safety: 'normal',
      connects: ['dawn-church', 'clinic', 'astral-rift'],
      description: 'โซนที่ราบทิศเหนือ',
    },
    {
      id: 'astral-rift',
      dayNote: 'ไร้สภาพอากาศปกติ (เวลาหยุดนิ่ง)',
      nightNote: 'เข้าถึงได้เฉพาะคืนฟ้าโปร่งผ่านปริศนาหอสมุดหลวง',
      name: 'มิติพิศวง (The Astral Rift)',
      restQuality: 'normal',
      safety: 'safe',
      connects: ['library'],
      description: 'รูทลับ 1% เข้าออกผ่านหอสมุดหลวงเท่านั้น',
    },
  ],
  // Sheet NPC tab: every row, by its starting grade. SS forms are not here: they only evolve (GDD §5).
  // `name` is the real name; grade B keeps it hidden behind `alias` until affinity +9. `alias` = the sheet's
  // Public_Alias (Q-161): what players see before they learn the truth, with no spoilers.
  npcs: [
    // ISK-239: `occupation` / `faction` are written from the NPC tab's Lore + Alignments; `schedule` = the NPC's rows of the
    // NPC_Schedule tab (apps/server/assets/npc-schedule.json), by NPC name, each place by its Location name.
    {
      id: 'beggar',
      name: 'โนอา',
      alias: 'เด็กขอทานตาบอดข้างหนึ่ง',
      rank: 'F',
      locationId: 'fountain',
      occupation: 'เด็กขอทาน',
      faction: 'เป็นกลาง',
      schedule: [at('fountain', ['SOLARION', 'HESPERION'], [], '"ช่วงบ่าย-ค่ำ"'), at('clinic', [], ['Rain'], '"ช่วงฝนตก" (ทุกช่วง) — ฝนตกชนะตารางที่น้ำพุ?')],
    },
    {
      id: 'amnesiac',
      name: 'ลูเซีย',
      alias: 'หญิงสาวผู้พกนาฬิกาพกตาย',
      rank: 'F',
      locationId: 'fountain',
      occupation: 'หญิงสาวความจำเสื่อม',
      faction: 'เป็นกลาง',
      schedule: [at('fountain', ['SOLARION'], [])],
    },
    {
      id: 'nun',
      name: 'ซิสเตอร์เอเลน่า',
      alias: 'แม่ชีผู้เหนื่อยล้าแห่งโบสถ์เก่า',
      rank: 'B',
      locationId: 'temple',
      occupation: 'แม่ชีดูแลสถานพยาบาล',
      faction: 'ศาสนจักร',
      schedule: [at('temple', ['EOSORIA', 'SOLARION'], [], '⚠ ชนกับสถานพยาบาล SOLARION'), at('clinic', ['SOLARION'], [], '⚠ ชนกับโบสถ์ SOLARION')],
    },
    {
      id: 'guard',
      name: 'จ่าสิบเอกการ์เร็ต',
      otherNames: ['การ์เร็ต'],
      alias: 'ทหารยามหน้าตาบึ้งตึง',
      rank: 'B',
      locationId: 'barracks',
      occupation: 'ทหารยามประตูเมือง',
      faction: 'ฝ่ายเมือง',
      schedule: [at('inn', ['SOLARION'], [], '⚠ ชนกับค่ายทหาร SOLARION — เลือกที่เดียว'), at('barracks', ['EOSORIA', 'SOLARION'], [], '⚠ ชนกับโรงเตี๊ยม SOLARION')],
    },
    {
      id: 'cloaked-man',
      name: 'วิคเตอร์',
      alias: 'ชายชุดคลุมมอมแมมในตรอกมืด',
      rank: 'B',
      locationId: 'market',
      occupation: 'นายหน้าค้าข่าวเถื่อน',
      faction: 'ใต้ดิน',
      schedule: [at('market', ['SOLARION', 'HESPERION'], [], '"บ่ายแก่–ค่ำ"')],
    },
    {
      id: 'merchant',
      name: 'มาร์คัส',
      alias: 'พ่อค้าเร่ผู้สวมแว่นหนา',
      rank: 'B',
      locationId: 'market',
      occupation: 'พ่อค้าวัตถุโบราณ',
      faction: 'เป็นกลาง',
      schedule: [
        at('forest', ['EOSORIA', 'SOLARION'], ['Clear'], '⚠ ชนกับย่านการค้า EOSORIA, SOLARION — อาจให้ป่าเฉพาะตอนแดดจ้า'),
        at('market', ['EOSORIA', 'SOLARION'], [], '⚠ ชนกับป่า (ดูแถวป่า)'),
        at('library', [], ['Rain'], '"ช่วงฝนตก"'),
      ],
    },
    {
      id: 'noble',
      name: 'ลอร์ดจูเลียน แวนเดอร์บิลต์',
      otherNames: ['ลอร์ดจูเลียน', 'จูเลียน'],
      alias: 'ขุนนางผู้มาเยือน',
      rank: 'A',
      locationId: 'manor',
      occupation: 'ขุนนางผู้ตรวจการลับ',
      faction: 'ฝ่ายเมือง',
      schedule: [at('theater', ['HESPERION'], []), at('manor', ['EOSORIA', 'SOLARION'], [])],
    },
    {
      id: 'archbishop',
      name: 'อาร์คบิชอป มัลคอล์ม',
      otherNames: ['มัลคอล์ม'],
      alias: 'นักบวชผู้ใจบุญประจำเมือง',
      rank: 'A',
      locationId: 'temple',
      occupation: 'อาร์คบิชอปประจำเมือง',
      faction: 'ศาสนจักร',
      schedule: [
        at('fountain', ['EOSORIA'], ['Clear'], '"ช่วงเช้าแดดจ้า"'),
        at('temple', ['HESPERION', 'NOCTHERION'], ['Dark Night'], '"ค่ำคืนเดือนมืด" — ตีความ ค่ำ = HESPERION + NOCTHERION'),
      ],
      gmNote: 'ผู้นำนักบวชลัทธิประจำเมือง',
    },
    {
      id: 'archivist',
      name: 'เลดี้เซเรน่า',
      otherNames: ['เซเรน่า'],
      alias: 'สตรีผู้ดูแลหอจดหมายเหตุ',
      rank: 'A',
      locationId: 'library',
      occupation: 'ผู้ดูแลหอจดหมายเหตุ',
      faction: 'เป็นกลาง',
      schedule: [
        at('theater', ['HESPERION', 'NOCTHERION'], ['Clear Night'], '⚠ ชนกับโบสถ์แห่งรุ่งอรุณคืนฟ้าโปร่ง'),
        at('dawn-church', ['HESPERION', 'NOCTHERION'], ['Clear Night'], '⚠ ชนกับโรงละคร'),
        at('library', ['EOSORIA', 'SOLARION'], []),
      ],
    },
    {
      id: 'light-spirit',
      name: 'ออเรเลีย',
      alias: 'ภูตแห่งแสงในแท่นบูชา',
      rank: 'S',
      locationId: 'dawn-church',
      occupation: 'ภูตผู้นำพาแสงสว่าง',
      faction: 'อื่นๆ',
      schedule: [at('dawn-church', ['EOSORIA'], ['Clear'])],
    },
    {
      id: 'dark-spirit',
      name: 'น็อกทิส',
      alias: 'เงาในรอยแยกใต้แท่นพิธี',
      rank: 'S',
      locationId: 'church-crypt',
      occupation: 'ภูตรับใช้แห่งความมืด',
      faction: 'อื่นๆ',
      schedule: [at('temple', ['HESPERION', 'NOCTHERION'], [], 'ผู้เล่นต้อง karma < -50 จึงพบ', 'karma < -50')],
    },
    {
      id: 'horizon-watcher',
      name: 'แอสทรา',
      alias: 'ผู้เฝ้ามองเส้นขอบฟ้า',
      rank: 'S',
      locationId: 'sea',
      occupation: 'ผู้เฝ้ามองเส้นขอบฟ้า',
      faction: 'อื่นๆ',
      schedule: [
        at('sea', ['HESPERION', 'NOCTHERION'], ['Clear Night'], '"ค่ำคืนฟ้าโปร่งไร้เมฆบนหน้าผาหิน"'),
        at('astral-rift', [], [], 'ประจำการตลอดเวลา (Period ว่าง = ทุกช่วง)'),
      ],
    },
  ],
  // Sheet World_Timeline tab, word for word: Event_Name = title, Player_Intervention_Effects =
  // interventionEffects, World_Drift_If_Ignored = outcome (what happens if nobody steps in),
  // Foreshadowing = foreshadowing at its Foreshadowing_Trigger morning. Town-wide events have no place
  // (Q-080); otherwise `locationIds` = every part of the sheet's Location ("A & B", "A / B") that is a
  // Location row, in sheet order (GEN-097, Q-160).
  timeline: [
    {
      id: 'd1-bread',
      day: 1,
      phase: 'EOSORIA',
      title: 'พิธีแจกขนมปังแห่งความเมตตา',
      interventionEffects:
        'Good: ช่วยซิสเตอร์เอเลน่าเปิดโปงหรือแจก Blessed Loaf แข่ง / Evil: ช่วยมัลคอล์มแจกขนมปังต้องสาปหรือผสม Vial of Black Ash',
      outcome: 'ชาวเมืองติดคำสาปจำนวนมาก ฐานมวลชนลัทธิในเมืองเพิ่มขึ้น +30% ส่งผลให้วันที่ 7 และ 10 รับมือยากขึ้น',
      // "Starts at once": the day 1 morning itself, so no earlier trigger.
      foreshadowing: 'เริ่มต้นแคมเปญทันที (ป้ายประกาศเชิญชวนร่วมพิธีแจกทาน)',
      locationIds: ['fountain'],
      npcIds: ['nun', 'archbishop'],
    },
    {
      id: 'd5-disaster',
      day: 5,
      phase: 'EOSORIA',
      title: 'ภัยพิบัติหมอกพิษปิดเมือง',
      interventionEffects: 'Good/Neutral: อพยพชาวนาและขนสมุนไพรเข้าสถานพยาบาล / Evil: กักตุนเสบียงปั่นราคาตลาดมืดหรือลอบสังหารในหมอก',
      outcome: 'ป่าและชายฝั่งถูกหมอกพิษปิดตาย (ฝืนเข้าเสีย Stamina -10/เทิร์น) ราคาอาหารและยาแพงขึ้น 2 เท่าตลอดวันที่ 5–9',
      foreshadowing: 'เช้าวันที่ 4: ข่าวลือสัตว์ป่าอพยพหนีออกจากป่าทิศตะวันออก',
      foreshadowAt: { day: 4, phase: 'EOSORIA' },
      crisis: true,
      locationIds: null, // ทั่วทั้งเมือง / ป่า / ชายฝั่ง
    },
    {
      id: 'd7-kidnapping',
      day: 7,
      phase: 'HESPERION',
      title: 'คืนแห่งการลักพาตัวเงียบ',
      interventionEffects:
        'Good: ร่วมมือกับลอร์ดจูเลียนและการ์เร็ตสกัดจับขบวนลักพาตัว (ปลดล็อกเลื่อนเกรดจูเลียนเป็น S) / Evil: ร่วมมือกับมัลคอล์มและน็อกทิสจับเครื่องสังเวยครบจำนวน',
      outcome: 'ลัทธิได้เครื่องสังเวยครบ พิธีกรรมวันที่ 10 รับบัพเต็มขั้น (ความยากในการขัดขวาง +5) และจูเลียนบาดเจ็บหนัก',
      foreshadowing: 'เช้าวันที่ 6: ประกาศเตือนคนหายปริศนาในตรอกเมือง',
      foreshadowAt: { day: 6, phase: 'EOSORIA' },
      crisis: true,
      locationIds: ['community', 'temple'], // ย่านชุมชน & โบสถ์
      npcIds: ['noble', 'guard', 'archbishop', 'dark-spirit'],
    },
    {
      id: 'd10-summoning',
      day: 10,
      phase: 'NOCTHERION',
      kind: 'climax',
      title: 'คืนจันทราโลหิต (สงครามความเชื่อ)',
      interventionEffects:
        'ตัดสินตามแผนการในแท็บ Day10_Strategies (Holy Crusade, Silent Rescue, Crimson Offering, หรือ Absolute Zero Law ลบล้างเวทมนตร์ทั้งหมด)',
      // Same as the Day10_Strategies D10-DRIFT row: no plan run, or every plan failed.
      outcome: 'ลัทธิอัญเชิญเทพมารจันทราโลหิตสำเร็จ เมืองตกอยู่ใต้ความมืดมิดตลอด 2 วันสุดท้าย (ฝ่าย Good ติดดีบัพหนัก)',
      foreshadowing: 'เช้าวันที่ 9: ดวงจันทร์เริ่มเปลี่ยนเป็นสีแดงฉานและลัทธิระดมพล',
      foreshadowAt: { day: 9, phase: 'EOSORIA' },
      strategyIds: ['D10-S1', 'D10-S2', 'D10-S3', 'D10-S4'],
      crisis: true,
      locationIds: ['temple', 'fountain'], // โบสถ์ / น้ำพุกลางเมือง
      npcIds: ['archbishop', 'dark-spirit'],
    },
    {
      id: 'd12-meteor',
      day: 12,
      phase: 'HESPERION',
      endPhase: 'NOCTHERION',
      kind: 'finale',
      title: 'วันพิพากษา: อุกกาบาตหมูเด้งจุติ',
      interventionEffects:
        'Good: สร้างม่านปาฏิหาริย์เบี่ยงวิถีอุกกาบาตปกป้องเมือง / Evil: ดูดซับพลังอุกกาบาตครองโลก / Neutral: ร่วมกับแอสทราและเซเรน่าลบล้างผลกระทบเป็นศูนย์',
      outcome:
        'อุกกาบาตหมูเด้งพุ่งชนเมือง! ผู้เล่นที่ไม่มีบัพป้องกันระดับสูงหรือไม่อยู่ในจุดหลบภัยจะพ่ายแพ้ (Bad Ending) เหลือรอดเฉพาะผู้ถือบัพ S/SS',
      foreshadowing: 'เช้าวันที่ 11: ท้องฟ้าเปลี่ยนเป็นสีม่วงอมชมพูและเกิดเสียงคำรามบนชั้นบรรยากาศ',
      foreshadowAt: { day: 11, phase: 'EOSORIA' },
      locationIds: null, // ท้องฟ้าเหนือเมือง / โบสถ์แห่งรุ่งอรุณ / ทะเล (the whole town)
      npcIds: ['horizon-watcher', 'archivist'],
    },
  ],
  // GDD §6.1 / Rules Spec §11: d100 1-70 standard, 71-99 special, 100 the secret route (the Astral Rift; the
  // Pocket Dimension is cut, Q-093 / Q-101). Spawn points are the sheet Start_Scenarios rows of each tier, by
  // name (`label` = Start_Scenarios Name): the server takes each row's Rate and starting stats from there.
  origins: [
    {
      id: 'standard',
      kind: 'standard',
      label: 'จุดเกิดมาตรฐาน',
      weight: 70,
      spawnPoints: [
        { id: 'busker', label: 'นักดนตรีพเนจรตกอับ', locationId: 'fountain' },
        { id: 'dishwasher', label: 'ลูกมือล้างจานประจำร้าน', locationId: 'inn' },
        { id: 'candle-orphan', label: 'เด็กกำพร้าผู้เฝ้าเชิงเทียน', locationId: 'temple' },
        { id: 'slime-survivor', label: 'ผู้รอดชีวิตจากท้องสไลม์', locationId: 'forest' },
        { id: 'farmhand', label: 'คนงานรับจ้างต่างถิ่น', locationId: 'farmland' },
        { id: 'extra', label: 'ตัวประกอบละครเวที', locationId: 'theater' },
        { id: 'new-thief', label: 'หัวขโมยหน้าใหม่หลังตรอก', locationId: 'market' },
        { id: 'shipwreck', label: 'ผู้รอดชีวิตจากเรืออับปาง', locationId: 'sea' },
        { id: 'stargazer', label: 'ผู้ดูแลหอดูดาวร้าง', locationId: 'dawn-church' },
        { id: 'amnesiac-patient', label: 'คนไข้ความจำเสื่อม', locationId: 'clinic' },
      ],
    },
    {
      id: 'special',
      kind: 'special',
      label: 'จุดเกิดพิเศษ',
      weight: 29,
      spawnPoints: [
        { id: 'sickly-heir', label: 'คุณชาย/คุณหนูขี้โรค', locationId: 'manor' },
        { id: 'conscript', label: 'ทหารเกณฑ์ประจำป้อม', locationId: 'barracks' },
        { id: 'archive-assistant', label: 'ผู้ช่วยบรรณารักษ์เขตต้องห้าม', locationId: 'library' },
        { id: 'heretic-apprentice', label: 'ศิษย์ฝึกหัดนอกรีต', locationId: 'church-crypt' },
      ],
    },
    {
      id: 'secret',
      kind: 'secret',
      label: 'รูทลับ',
      weight: 1,
      spawnPoints: [{ id: 'astral-drifter', label: 'ผู้หลงทางเหนือกาลเวลา', locationId: 'astral-rift' }],
    },
  ],
  // GEN-042 Rules Spec §5 (bands fixed, text editable).
  socialTitles: [
    { min: -100, max: -61, title: 'ภัยของเมือง' },
    { min: -60, max: -31, title: 'เงามืดผู้ต้องสงสัย' },
    { min: -30, max: -11, title: 'คนน่าสงสัย' },
    { min: -10, max: 10, title: 'คนแปลกหน้า' },
    { min: 11, max: 30, title: 'คนคุ้นหน้า' },
    { min: 31, max: 60, title: 'ผู้ใจบุญ' },
    { min: 61, max: 100, title: 'วีรชนแห่งเมือง' },
  ],
  // GDD §4.2 example condition; the name is a PLACEHOLDER.
  legendaries: [
    {
      id: 'dawn-blessing',
      name: 'พรแห่งแสงรุ่ง',
      type: 'skill',
      condition: 'ทำความดีและอธิษฐานต่อพระเจ้าต่อเนื่อง 10 วัน',
      counter: 'streak_days',
      target: 10,
    },
  ],
};

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/**
 * Parsed once on first use, so a broken template fails loudly instead of reaching a game. ISK-161: not at import,
 * so a bundle that never calls defaultScenario() drops the template (the web must not ship the secret place).
 */
let parsed: Scenario | undefined;

/** A fresh, editable copy of the default template. */
export function defaultScenario(): Scenario {
  parsed ??= deepFreeze(Scenario.parse(template));
  // Plain JSON data, so a JSON round trip is a full deep copy (and works in the browser build too).
  return JSON.parse(JSON.stringify(parsed)) as Scenario;
}
