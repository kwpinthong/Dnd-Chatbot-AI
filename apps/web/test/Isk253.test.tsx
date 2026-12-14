// ISK-253: the phone frame puts data-keyboard on [data-design=mobile-play] while the keyboard covers the screen.
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileLayout } from '../src/play/chat/MobileLayout.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Phone() {
  const trigger = useRef<HTMLButtonElement>(null);
  const none = () => {};
  return (
    <div className="play">
      <MobileLayout hud={<div>HUD</div>} feed={<p>feed</p>} actions={<form aria-label="bar" />} panel={() => null} menu={{ open: false, onClose: none, trigger, actions: { onHistory: none, onBack: none, onGameList: none, onFeedback: none } }} />
    </div>
  );
}

describe('ISK-253', () => {
  it('ISK-253_C5_data_keyboard_follows_visual_viewport', () => {
    const vv = Object.assign(new EventTarget(), { height: 844 });
    vi.stubGlobal('innerHeight', 844);
    vi.stubGlobal('visualViewport', vv);
    const { container } = render(<Phone />);
    const frame = container.querySelector('[data-design=mobile-play]')!;
    expect(frame.hasAttribute('data-keyboard')).toBe(false);
    vv.height = 400;
    act(() => {
      vv.dispatchEvent(new Event('resize'));
    });
    expect(frame.hasAttribute('data-keyboard')).toBe(true);
    vv.height = 844;
    act(() => {
      vv.dispatchEvent(new Event('resize'));
    });
    expect(frame.hasAttribute('data-keyboard')).toBe(false);
  });
});
