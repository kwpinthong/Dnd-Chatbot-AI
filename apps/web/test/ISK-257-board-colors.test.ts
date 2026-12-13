// @vitest-environment node
// ISK-257: 21 design boards moved from Amber Tide (navy) to Core colours with the same layout.
// Capture mode: ISK257_CAPTURE_BEFORE=<dir holding the old html/ folder> writes before-boxes.json + before/*.png.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Browser } from '@playwright/test';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const HTML = join(root, 'docs/design/ui-v1/html');
const EVID = join(root, 'docs/evidence/shots/ISK-257');
const IDS = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9', 'G1', 'G2', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'M3', 'P3', 'P4', 'S1'];
const view = (id: string) => (id === 'M3' ? { width: 390, height: 844 } : { width: 1366, height: 900 });
const file = (id: string, dir = HTML) => join(dir, `UI-${id}.html`);
const OLD = /#0F1A2B|#16243A|#3CCFC0|#F0B44C|rgba\(11, *20, *34/i;
const captureDir = process.env.ISK257_CAPTURE_BEFORE;

type Box = { i: number; tag: string; x: number; y: number; w: number; h: number; disp: boolean };
type Shot = { boxes: Box[]; colors: { app: string | null; primary: string | null; text: string }; png: Buffer };

async function shoot(browser: Browser, id: string, dir: string): Promise<Shot> {
  const page = await browser.newPage({ viewport: view(id) });
  await page.goto(pathToFileURL(file(id, dir)).href, { waitUntil: 'load', timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  const boxes: Box[] = await page.evaluate(() => {
    const out: Box[] = [];
    document.querySelectorAll('body *').forEach((el, i) => {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim());
      if (!own) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const ff = getComputedStyle(el).fontFamily;
      out.push({ i, tag: el.tagName, x: r.x, y: r.y, w: r.width, h: r.height, disp: /Trirong|Georgia/.test(ff) });
    });
    return out;
  });
  const colors = await page.evaluate(() => {
    const css = (s: string, p: 'backgroundColor' | 'color') => { const e = document.querySelector(s); return e ? getComputedStyle(e)[p] : null; };
    return { app: css('.app', 'backgroundColor'), primary: css('.btn.primary', 'backgroundColor'), text: css('.app', 'color') ?? '' };
  });
  const png = await page.screenshot({ fullPage: true });
  await page.close();
  return { boxes, colors, png };
}

describe('ISK-257', () => {
  let browser: Browser;
  const after: Record<string, Shot> = {};
  beforeAll(async () => {
    browser = await chromium.launch();
    if (captureDir) return;
    for (const id of IDS) after[id] = await shoot(browser, id, HTML);
  }, 300000);
  afterAll(async () => { await browser?.close(); });

  if (captureDir) {
    it('capture before', async () => {
      mkdirSync(join(EVID, 'before'), { recursive: true });
      const all: Record<string, Box[]> = {};
      for (const id of IDS) {
        const s = await shoot(browser, id, resolve(captureDir));
        all[id] = s.boxes;
        writeFileSync(join(EVID, 'before', `${id}.png`), s.png);
      }
      writeFileSync(join(EVID, 'before-boxes.json'), JSON.stringify(all));
    }, 300000);
    return;
  }

  it('ISK-257_C1_no_amber_tide', () => {
    let read = 0;
    for (const id of IDS) {
      const src = readFileSync(file(id), 'utf8');
      expect(src.length, id).toBeGreaterThan(1000);
      read++;
      expect(OLD.test(src), id).toBe(false);
    }
    expect(read).toBe(21);
  });

  it('ISK-257_C2_boxes_same_layout', () => {
    const before: Record<string, Box[]> = JSON.parse(readFileSync(join(EVID, 'before-boxes.json'), 'utf8'));
    const report: Record<string, unknown> = {};
    for (const id of IDS) {
      const b = before[id] ?? [];
      const a = after[id]!.boxes;
      expect(b.length, `${id} before count`).toBeGreaterThan(0);
      expect(a.length, `${id} count`).toBe(b.length);
      let worst = 0;
      let worstDisp = 0;
      for (const [k, o] of b.entries()) {
        const n = a[k]!;
        expect(n.i, `${id} #${k}`).toBe(o.i);
        const d = Math.max(...(['x', 'y', 'w', 'h'] as const).map((p) => Math.abs(n[p] - o[p])));
        if (o.disp) worstDisp = Math.max(worstDisp, d);
        else worst = Math.max(worst, d);
      }
      report[id] = { compared: b.length, maxDiffText: +worst.toFixed(2), maxDiffHeading: +worstDisp.toFixed(2) };
      expect.soft(worst, `${id} text boxes`).toBeLessThanOrEqual(1);
      expect.soft(worstDisp, `${id} heading boxes`).toBeLessThanOrEqual(4);
    }
    mkdirSync(EVID, { recursive: true });
    writeFileSync(join(EVID, 'boxes.json'), JSON.stringify(report, null, 1));
  });

  it('ISK-257_C3_before_after_core_colors', () => {
    let pairs = 0;
    for (const id of IDS) {
      const s = after[id]!;
      expect(s.colors.app, `${id} bg`).toBe('rgb(16, 22, 19)');
      expect(s.colors.text, `${id} text`).toBe('rgb(243, 234, 216)');
      if (s.colors.primary) expect(s.colors.primary, `${id} button`).toBe('rgb(219, 183, 128)');
      const p0 = PNG.sync.read(readFileSync(join(EVID, 'before', `${id}.png`)));
      const p1 = PNG.sync.read(s.png);
      const out = new PNG({ width: p0.width + p1.width + 8, height: Math.max(p0.height, p1.height) });
      out.data.fill(255);
      PNG.bitblt(p0, out, 0, 0, p0.width, p0.height, 0, 0);
      PNG.bitblt(p1, out, 0, 0, p1.width, p1.height, p0.width + 8, 0);
      const pair = join(EVID, `${id}-before-after.png`);
      writeFileSync(pair, PNG.sync.write(out));
      expect(existsSync(pair), id).toBe(true);
      pairs++;
    }
    expect(pairs).toBe(21);
  }, 60000); // 21 PNG encodes run near the 5 s default under full-suite load

  it('ISK-257_C4_own_diff_skips_p_m_map', () => {
    const names = execFileSync('git', ['-C', root, 'diff', '--name-only', 'ffb1868', 'HEAD'], { encoding: 'utf8' }).split('\n');
    // before commit HEAD == ffb1868 and the work is in the tree: include the working tree too
    const tree = execFileSync('git', ['-C', root, 'diff', '--name-only', 'ffb1868'], { encoding: 'utf8' }).split('\n');
    const all = [...names, ...tree].filter(Boolean);
    expect(all.some((n) => /UI-(E|G|A|M3|P3|P4|S1)/.test(n))).toBe(true);
    expect(all.filter((n) => /UI-(P1|P2|M1|M2|MAP7|MAP8)\.html$/.test(n))).toEqual([]);
  });
});
