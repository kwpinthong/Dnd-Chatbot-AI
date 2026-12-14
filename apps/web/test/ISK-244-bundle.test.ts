// @vitest-environment node
// ISK-244 C8: with the create form's scenario step gone, the production bundle still never names the secret place.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));
}

describe('ISK-244 bundle', () => {
  it('ISK-244_C8_bundle_has_no_astral_rift', { timeout: 300_000 }, () => {
    const out = mkdtempSync(join(tmpdir(), 'isk244-dist-'));
    try {
      execFileSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { cwd: root, stdio: 'pipe' });
      const files = filesUnder(out);
      const js = files.filter((f) => f.endsWith('.js'));
      expect(js.length).toBeGreaterThan(0);
      // The build really holds the create form.
      expect(js.some((f) => readFileSync(f, 'utf8').includes('สร้างเกมและรับโค้ด'))).toBe(true);
      const leaks = files.filter((f) => readFileSync(f).toString('utf8').includes('astral-rift'));
      expect(leaks).toEqual([]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
