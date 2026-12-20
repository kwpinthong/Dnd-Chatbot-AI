import { describe, expect, it } from 'vitest';
import { defaultScenario, Scenario, type ScenarioInput } from '../src/index.ts';

/** ISK-239: the scenario's NPC (occupation, faction, skills, schedule, avatar) and place (day / night note) fields. */

const SEREN = { id: 'seren', name: 'อาจารย์เซเรน', alias: 'นักปราชญ์ลึกลับ', rank: 'A', locationId: 'library' } as const;
const entry = (locationId: string) => ({ locationId, periods: ['EOSORIA'], weathers: [], note: '' });

function withSeren(extra: Record<string, unknown>): ScenarioInput {
  const base = defaultScenario();
  return { ...base, npcs: [...base.npcs, { ...SEREN, ...extra }] } as ScenarioInput;
}

describe('ISK-239 scenario schema', () => {
  it('ISK-239_C2_schedule_location_must_exist', () => {
    const ok = Scenario.safeParse(withSeren({ schedule: [entry('market')] }));
    expect(ok.success).toBe(true);

    const base = defaultScenario();
    const bad = Scenario.safeParse(withSeren({ schedule: [entry('???')] }));
    expect(bad.success).toBe(false);
    if (bad.success) return;
    const seren = base.npcs.length;
    const issues = bad.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    expect(issues).toEqual([{ path: `npcs.${seren}.schedule.0.locationId`, message: 'ไม่พบสถานที่ "???" เลือกจากรายการสถานที่' }]);
  });

  it('ISK-239_C4_old_scenario_without_new_fields_parses', () => {
    const base = JSON.parse(JSON.stringify(defaultScenario())) as {
      npcs: Record<string, unknown>[];
      locations: Record<string, unknown>[];
    };
    for (const n of base.npcs) for (const key of ['occupation', 'faction', 'skills', 'schedule', 'avatarImageId']) delete n[key];
    for (const l of base.locations) for (const key of ['dayNote', 'nightNote']) delete l[key];
    const parsed = Scenario.safeParse(base);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.npcs.length).toBe(12);
    expect(parsed.data.npcs[0]!.schedule).toEqual([]);
    expect(parsed.data.npcs[0]!.avatarImageId).toBeNull();
    expect(parsed.data.locations[0]!.dayNote).toBe('');
  });

  it('ISK-239_C6_note_limit_200', () => {
    const at = (len: number) => {
      const s = defaultScenario();
      s.locations.find((l) => l.id === 'market')!.dayNote = 'ก'.repeat(len);
      return Scenario.safeParse(s);
    };
    expect(at(200).success).toBe(true);
    const over = at(201);
    expect(over.success).toBe(false);
    if (over.success) return;
    const marketIndex = defaultScenario().locations.findIndex((l) => l.id === 'market');
    expect(over.error.issues.map((i) => i.path.join('.'))).toEqual([`locations.${marketIndex}.dayNote`]);
  });

  it('ISK-239_C3_occupation_faction_limits', () => {
    expect(Scenario.safeParse(withSeren({ occupation: 'ก'.repeat(40), faction: 'ใต้ดิน' })).success).toBe(true);
    const long = Scenario.safeParse(withSeren({ occupation: 'ก'.repeat(41) }));
    expect(long.success).toBe(false);
    const faction = Scenario.safeParse(withSeren({ faction: 'xxx' }));
    expect(faction.success).toBe(false);
    if (long.success || faction.success) return;
    expect(long.error.issues[0]!.path.join('.')).toMatch(/^npcs\.\d+\.occupation$/);
    expect(faction.error.issues[0]!.path.join('.')).toMatch(/^npcs\.\d+\.faction$/);
  });
});
