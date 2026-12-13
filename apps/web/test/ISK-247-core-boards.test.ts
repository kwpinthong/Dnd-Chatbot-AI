// @vitest-environment node
// ISK-247: UI-P1/P2/M1/M2 are Core boards built from the repo's own assets (docs/design/ui-v1/core/core_ref.py).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { JSDOM } from 'jsdom';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const HTML = join(root, 'docs/design/ui-v1/html');
const PREVIEW = join(root, 'docs/design/ui-v1/core/preview');
const EVIDENCE = join(root, 'docs/evidence/shots/ISK-247');
const BOARDS = [
  { id: 'P1', w: 1366, h: 900, dpr: 1 },
  { id: 'P2', w: 1366, h: 900, dpr: 1 },
  { id: 'M1', w: 390, h: 844, dpr: 2 },
  { id: 'M2', w: 390, h: 844, dpr: 2 },
];
const file = (id: string) => join(HTML, `UI-${id}.html`);
const html = (id: string) => readFileSync(file(id), 'utf8');
const text = (id: string) => new JSDOM(html(id)).window.document.body.textContent ?? '';

describe('ISK-247', () => {
  it('ISK-247_C2_assets_exist', () => {
    let checked = 0;
    for (const { id } of BOARDS) {
      const src = html(id);
      expect(src).not.toContain('data:image');
      const refs = [...src.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1]));
      for (const r of refs as string[]) {
        checked++;
        expect(existsSync(resolve(HTML, r.split('?')[0]!)), `${id}: ${r}`).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('ISK-247_C3_selectors', () => {
    for (const id of ['P1', 'M1']) {
      const doc = new JSDOM(html(id)).window.document;
      for (const s of ['header.masthead', 'main.stage', '.location-group', 'section.log-panel', 'section.sprite-area', 'section.action-dock']) {
        expect(doc.querySelectorAll(s).length, `${id} ${s}`).toBe(1);
      }
    }
    for (const id of ['P2', 'M2']) expect(new JSDOM(html(id)).window.document.querySelectorAll('dialog.panel-skills').length, id).toBe(1);
  });

  it('ISK-247_C4_text', () => {
    const p1 = text('P1');
    for (const s of ['ส่งแล้ว 3/4', 'ทอย d20 = 15', 'ปานกลาง', 'ติดสถานะ หวาดกลัว', 'ยามดึก', '41/200']) expect(p1, s).toContain(s);
    for (const s of ['รอต้น', '0:48', '15 + 2', '= 17', 'ตาพร่า', '35/35', '12/44', '30/32', 'พิมพ์อยู่', 'วิกาล']) expect(p1, s).not.toContain(s);
    const p2 = text('P2');
    expect(p2).toContain('กรรม ใจดี');
    for (const s of ['+12', 'ถึงยามเช้า', 'ฝ่ายดี']) expect(p2, s).not.toContain(s);
  });

  it('ISK-247_C7_only_four_webp', () => {
    // ISK-247's own commit, so the check still holds after it is merged into develop
    const out = execFileSync('git', ['-C', root, 'diff', '--name-only', 'ffb1868^', 'ffb1868', '--', 'docs/design/ui-v1/img'], { encoding: 'utf8' });
    const files = out.split('\n').filter(Boolean).sort();
    expect(files).toEqual(['M1', 'M2', 'P1', 'P2'].map((b) => `docs/design/ui-v1/img/${b}.webp`));
  });

  // browser cases: measure like docs/design/ui-v1/core/measure.py
  describe('in browser', () => {
    let browser: Awaited<ReturnType<typeof chromium.launch>>;
    beforeAll(async () => {
      browser = await chromium.launch();
    });
    afterAll(async () => {
      await browser?.close();
    });
    const measure = async (id: string, w: number, h: number) => {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await page.goto(pathToFileURL(file(id)).href);
      await page.evaluate(() => document.fonts.ready);
      const r = await page.evaluate(() => {
        const vis = (e: Element) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden';
        };
        const small = [...document.querySelectorAll('button,input,[role=button]')]
          .filter(vis)
          .map((e) => ({ c: e.className || e.tagName, w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }))
          .filter((x) => x.w < 44 || x.h < 44);
        const tiny: string[] = [];
        let buttons = 0;
        document.querySelectorAll('body *').forEach((e) => {
          if (e.tagName === 'BUTTON' && vis(e)) buttons++;
          if (vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12)
            tiny.push(`${e.className || e.tagName}:${e.textContent?.trim().slice(0, 14)}`);
        });
        const hdr = document.querySelector('header.masthead')?.getBoundingClientRect().height ?? -1;
        return { small, tiny, buttons, hdr: Math.round(hdr), hscroll: document.documentElement.scrollWidth > innerWidth };
      });
      await page.close();
      return r;
    };

    it('ISK-247_C5_mobile_measure', async () => {
      for (const id of ['M1', 'M2']) {
        const r = await measure(id, 390, 844);
        expect(r.buttons, `${id} has visible buttons`).toBeGreaterThan(3);
        expect(r.small, `${id} small`).toEqual([]);
        expect(r.tiny, `${id} tiny`).toEqual([]);
        expect(r.hscroll, `${id} hscroll`).toBe(false);
        expect(r.hdr, `${id} header`).toBeGreaterThan(0);
        expect(r.hdr, `${id} header`).toBeLessThanOrEqual(120);
      }
    });

    it('ISK-247_C6_desktop_measure', async () => {
      for (const id of ['P1', 'P2']) {
        const r = await measure(id, 1366, 900);
        expect(r.buttons, `${id} has visible buttons`).toBeGreaterThan(3);
        expect(r.tiny, `${id} tiny`).toEqual([]);
        expect(r.hscroll, `${id} hscroll`).toBe(false);
      }
    });

    it('ISK-247_C1_pairs', async () => {
      mkdirSync(EVIDENCE, { recursive: true });
      for (const { id, w, h, dpr } of BOARDS) {
        const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
        await page.goto(pathToFileURL(file(id)).href);
        await page.evaluate(() => document.fonts.ready);
        const shot = PNG.sync.read(await page.screenshot());
        await page.close();
        const prev = PNG.sync.read(readFileSync(join(PREVIEW, `${id}.png`)));
        expect([shot.width, shot.height], id).toEqual([prev.width, prev.height]);
        const pair = new PNG({ width: prev.width * 2, height: prev.height });
        PNG.bitblt(prev, pair, 0, 0, prev.width, prev.height, 0, 0);
        PNG.bitblt(shot, pair, 0, 0, shot.width, shot.height, prev.width, 0);
        writeFileSync(join(EVIDENCE, `${id}-pair.png`), PNG.sync.write(pair));
        // layout equal; colour of recoloured images and the font may differ, so the allowance is generous
        const diff = pixelmatch(prev.data, shot.data, undefined, prev.width, prev.height, { threshold: 0.3 });
        const ratio = diff / (prev.width * prev.height);
        console.log(`ISK-247 ${id} diff ratio ${ratio.toFixed(4)}`);
        expect(ratio, id).toBeLessThan(0.08);
      }
    });
  });
});
