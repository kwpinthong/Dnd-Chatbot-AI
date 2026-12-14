// ISK-250: the stage of the desktop Play room (mockup UI-P1 main.stage): what is in it, what is gone, and the colours.
import { cleanup, render, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { scenarioById } from '../src/mock/scenarios.ts';
import { PlayRoom } from '../src/PlayRoom.tsx';
import { contrast } from './contrast.ts';

const noop = () => {};
let uninstall: () => void;
let cell = 0;
beforeEach(() => {
  localStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
});

async function playRoom(scenario = 'design-play') {
  const { talkingTo, draft, scene } = scenarioById(scenario);
  render(<PlayRoom apiBaseUrl={mockBaseUrl(scenario, `i250-${++cell}`)} token={MOCK_TOKEN} onBack={noop} onGameList={noop} onNeedCharacter={noop} onSessionLost={noop} mock={{ talkingTo, draft, scene }} />);
  return waitFor(() => {
    const el = document.querySelector<HTMLElement>('[data-design=stage]');
    expect(el).toBeTruthy();
    expect(el!.textContent).toContain('ตา 2/2');
    expect(el!.textContent).toContain('ติดสถานะ หวาดกลัว'); // the feed has arrived too
    if (scenario === 'design-play') expect(el!.querySelector('.chat-bubble--own')).toBeTruthy();
    return el!;
  });
}

describe('ISK-250', () => {
  it('ISK-250_C4_old_right_column_is_gone', async () => {
    const stage = await playRoom();
    // the stage is up, so the page is loaded; then none of the old column's pieces is on the page
    expect(stage.tagName).toBe('MAIN');
    // (ISK-254: the old names are built, not written out, so a grep for the old layout's data-design names finds no use of them)
    const old = ['self-top', 'party-row', 'skills-content'].map((n) => `[data-design=${n}]`);
    for (const sel of [...old, '.play-place__travel', '.info-panel']) {
      expect(document.querySelector(sel), sel).toBeNull();
    }
  });

  it('ISK-250_C6_head_and_no_player_faces', async () => {
    const stage = await playRoom();
    const head = stage.querySelector('[data-design=turn-bar]')!;
    expect(head.textContent).toContain('ตา 2/2');
    expect(head.textContent).toContain('ส่งแล้ว 3/4');
    expect(head.querySelector('img')).toBeNull();
    // the boxes are there (we looked at something), and neither has a face
    const own = stage.querySelector('.chat-bubble--own')!;
    const npc = stage.querySelector('.chat-bubble--npc')!;
    expect(own.textContent).toContain('ข้าจะใช้ Luminous Strike');
    expect(npc.textContent).toContain('อย่าเพิ่งเข้าไป');
    expect(own.closest('.chat-row')!.querySelector('img')).toBeNull();
    expect(npc.closest('.chat-row')!.querySelector('img')).toBeNull();
    expect(stage.querySelector('.chat-avatar')).toBeNull();
    for (const word of ['รอต้น', '15 + 2', '= 17', 'ตาพร่า']) expect(stage.textContent, word).not.toContain(word);
    // the roll card and the chip are the ones of ours only
    expect(stage.textContent).toContain('ทอย d20');
    expect(stage.textContent).toContain('ติดสถานะ หวาดกลัว');
  });

  it('ISK-250_C7_contrast', () => {
    // paths from this file, not the cwd (other tests may change it in the same worker)
    const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const tokens = readFileSync(join(src, 'tokens.css'), 'utf8');
    const css = readFileSync(join(src, 'play/chat/stage.css'), 'utf8');
    const value = (name: string): string => {
      const hit = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(tokens);
      expect(hit, name).toBeTruthy();
      return hit![1]!;
    };
    // [selector of stage.css, text token, background token]
    const pairs: [string, string, string][] = [
      ['.scene-location h2', '--text', '--stage-scrim'],
      ['.scene-location small', '--stage-place-sub', '--stage-scrim'],
      ['.chat-bubble--npc', '--text', '--stage-npc'],
      ['.chat-who--npc', '--stage-who', '--stage-npc'],
      ['.chat-bubble--own', '--text', '--stage-own'],
      ['.chat-who--own', '--stage-who', '--stage-own'],
      ['.chat-narration__text', '--stage-narr', '--stage-scrim'],
      ['.chat-tag--narrator', '--accent', '--stage-scrim'],
    ];
    for (const [selector, fg, bg] of pairs) {
      const rule = css.split('}').find((r) => r.includes(`[data-design='stage'] ${selector} {`) || r.includes(`${selector} {`));
      expect(rule, selector).toBeTruthy();
      expect(rule, selector).toContain(`var(${fg})`);
      expect(contrast(value(fg), value(bg)), `${selector} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
