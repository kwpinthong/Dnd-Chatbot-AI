// ISK-254: the B-078 design tests (ISK-195..205) after the Core board: the map in e2e/design/README.md, the headers of the retired
// files, the compare thresholds, and no use of the old layout's data-design names in apps/web/test and e2e.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

// every test of the nine files at develop ad70758 (git show ad70758:e2e/design/ISK-<n>.design.ts)
const OLD_TESTS = [
  'ISK-195_C3_bare_gallery',
  'ISK-195_C4_self_compare',
  'ISK-195_C5_size_mismatch_and_masks',
  'ISK-195_C6_selectors_union',
  'ISK-195_C8_region_outside_viewport',
  'ISK-196_C3_topbar_compare',
  'ISK-196_C4_main_and_columns_boxes',
  'ISK-197_C3_row_boxes',
  'ISK-197_C4_party_compare',
  'ISK-198_C7_feed_compare',
  'ISK-199_C5_action_bar_compare',
  'ISK-199_C8_height_with_chips',
  'ISK-200_C5_self_top_compare',
  'ISK-200_C6_self_status_compare',
  'ISK-200_C7_skills_compare',
  'ISK-201_C3_skill_dialog_compare',
  'ISK-202_C5_sizes_no_overflow',
  'ISK-202_C6_play_compare',
  'ISK-202_C7_skill_sheet_compare',
  'ISK-202_C8_status_sheet_compare',
  'ISK-205_C1_bar_at_column_bottom',
  'ISK-205_C2_bar_top_offset',
  'ISK-205_C3_use_button_in_view_and_focused',
];

const walk = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'shots' || name === 'test-results') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|md|mjs|json)$/.test(name)) out.push(p);
  }
  return out;
};

describe('ISK-254', () => {
  it('ISK-254_C3_readme_has_every_old_test', () => {
    const rows = read('e2e/design/README.md').split('\n').filter((l) => l.startsWith('|'));
    for (const name of OLD_TESTS) {
      const row = rows.find((l) => l.includes(name));
      expect(row, `no row for ${name}`).toBeDefined();
      // the row says where it went (a new test: file + Case) or why it is removed
      expect(row, name).toMatch(/removed:|kept|ISK-\d+\.design\.ts ISK-\d+_C\d+/);
    }
  });

  it('ISK-254_C4_retired_files_say_why', () => {
    for (const [file, pointer] of [
      ['ISK-197', 'ISK-249 C1'],
      ['ISK-200', 'ISK-250 C1'],
    ] as const) {
      const path = `e2e/design/${file}.design.ts`;
      let head: string;
      try {
        head = read(path).split('\n').slice(0, 12).join('\n');
      } catch {
        // the file may be deleted instead, then the README row carries the reason
        const readme = read('e2e/design/README.md');
        expect(readme).toContain(`${file}.design.ts`);
        expect(readme).toContain(pointer);
        continue;
      }
      expect(head, path).toMatch(/Core board has no .*column/);
      expect(head, path).toContain(pointer);
    }
  });

  it('ISK-254_C5_compare_thresholds_unchanged', () => {
    const src = read('e2e/design/compare.ts');
    expect(src).toMatch(/MAX_DIFF_PCT = 2;/);
    expect(src).toMatch(/MAX_SIZE_DIFF = 2;/);
  });

  it('ISK-254_C6_no_old_layout_names', () => {
    // built from parts so this file does not match its own search
    const old = new RegExp(['data-', 'design=\\W?(', ['topbar', 'party-row', 'self-top', 'action-bar', 'play-main'].join('|'), ')'].join(''));
    const self = join(ROOT, 'apps', 'web', 'test', 'ISK-254-design-map.test.ts');
    const hits: string[] = [];
    for (const dir of ['apps/web/test', 'e2e']) {
      for (const f of walk(join(ROOT, dir))) {
        if (f === self) continue;
        readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
          if (old.test(line)) hits.push(`${f}:${i + 1}`);
        });
      }
    }
    expect(hits).toEqual([]);
  });
});
