import type { NpcAlignment } from '@isekai/rules';
import type { SheetNpc } from './sheet.ts';

/**
 * The picture set of each sheet NPC (`npc-NN` in apps/web/src/assets/npcs), by the sheet key. Only the server holds this
 * list: the web gets a number, so neither a file name nor the bundle tells a real name or who an evolved form is.
 */
const ART: Readonly<Record<string, string>> = {
  โนอา: 'npc-01',
  ลูเซีย: 'npc-02',
  แม่ชีผู้เหนื่อยล้าแห่งโบสถ์เก่า: 'npc-03',
  ทหารยามหน้าตาบึ้งตึง: 'npc-04',
  ชายชุดคลุมมอมแมมในตรอกมืด: 'npc-05',
  พ่อค้าเร่ผู้สวมแว่นหนา: 'npc-06',
  'ลอร์ดจูเลียน แวนเดอร์บิลต์': 'npc-07',
  'อาร์คบิชอป มัลคอล์ม': 'npc-08',
  'เลดี้เซเรน่า แห่งหอจดหมายเหตุ': 'npc-09',
  ออเรเลีย: 'npc-10',
  น็อกทิส: 'npc-11',
  แอสทรา: 'npc-12',
};

const EVOLVED_ART: Readonly<Record<string, Partial<Record<NpcAlignment, string>>>> = {
  โนอา: { Good: 'npc-13', Evil: 'npc-14' },
  ลูเซีย: { Neutral: 'npc-15' },
};

/** `{ art }` for one player's view of an NPC; `{}` for an NPC without a picture (a scenario-only one). */
export function npcArt(sheet: SheetNpc | undefined, bond: { evolvedGrade: string | null; evolvedAlignment: NpcAlignment | null } | undefined): { art?: string } {
  if (!sheet) return {};
  const evolved = bond?.evolvedGrade && bond.evolvedAlignment ? EVOLVED_ART[sheet.key]?.[bond.evolvedAlignment] : undefined;
  const art = evolved ?? ART[sheet.key];
  return art ? { art } : {};
}
