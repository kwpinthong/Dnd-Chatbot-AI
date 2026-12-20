// ISK-217: the origin card as the board UI-E8: the place card of the start place, and the panel 'สิ่งที่เจ้ามีตอนนี้'.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import keyart from '../src/assets/illustrations/home-keyart.webp';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { OriginCard } from '../src/OriginCard.tsx';
import { placeCard } from '../src/play/place-art.ts';

let uninstall: () => void;
let cell = 0;
const base = (scenario: string) => mockBaseUrl(scenario, `q${++cell}`);

beforeEach(() => {
  localStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
  vi.restoreAllMocks();
});

const NAME = 'ซากหอคอยใต้จันทร์อำพัน';

async function openCard(scenario: string, onClose: () => void = () => {}) {
  render(<OriginCard apiBaseUrl={base(scenario)} token={MOCK_TOKEN} onClose={onClose} />);
  return screen.findByRole('dialog', { name: NAME });
}

describe('ISK-217: the origin card as the board UI-E8', () => {
  it('ISK-217_C1_placeCard: a place card by id; the astral rift has none before it is found', () => {
    const market = placeCard('market');
    expect(market).not.toBeNull();
    expect(market).toMatch(/place-cards\/market.*\.webp/);
    expect(placeCard('astral-rift')).toBeNull();
    expect(placeCard('no-such-place')).toBeNull();
  });

  it('ISK-217_C2_card: the place card, the name, the rarity label and the start button', async () => {
    const card = await openCard('design-e8');
    const img = within(card).getByRole('img', { name: 'หอสมุดหลวง' });
    expect(img.getAttribute('src')).toBe(placeCard('library'));
    expect(within(card).getByRole('heading', { name: NAME })).toBeTruthy();
    expect(within(card).getByText('จุดเกิดหายาก · พบ 1 ใน 3')).toBeTruthy();
    expect(await within(card).findByRole('button', { name: 'เริ่มวันที่ 1' })).toBeTruthy();
    cleanup();

    // the common start: its label, and no odds
    render(<OriginCard apiBaseUrl={base('normal')} token={MOCK_TOKEN} onClose={() => {}} />);
    const common = await screen.findByRole('dialog', { name: 'ลูกมือล้างจานประจำร้าน' });
    expect(within(common).getByText('จุดเกิดทั่วไป')).toBeTruthy();
    expect(common.textContent).not.toContain('พบ 1 ใน');
  });

  it('ISK-217_C3_have_panel: the gift, the starting status chip, and the companion box only when there is one', async () => {
    await openCard('design-e8');
    const have = screen.getByRole('region', { name: 'สิ่งที่เจ้ามีตอนนี้' });
    expect(have.getAttribute('data-design')).toBe('origin-have');
    expect(within(have).getByText('Blessing of Hearth')).toBeTruthy();
    expect(within(have).getByText('ติดตัว · ฟื้น HP +8')).toBeTruthy();
    expect(within(have).getByText('สถานะเริ่มต้น')).toBeTruthy();
    await waitFor(() => expect(within(have).getByText('อวยพร')).toBeTruthy());
    expect(have.textContent).not.toContain('ช่วง');
    // the small lines: HP / stamina / coins, the first title, the conduct word
    expect(have.textContent).toContain('HP 40/40');
    expect(have.textContent).toContain('ฉายาแรก');
    expect(have.textContent).toContain('ความประพฤติตอนนี้');
    expect(within(have).queryByText('เพื่อนร่วมทาง')).toBeNull();
    cleanup();

    // a start with a partner
    const real = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes('/api/game/companions') ? Response.json({ companions: [{ ref: 'n-1', name: 'โนอา', nameRevealed: true, role: 'main' }] }) : real(input, init)) as typeof fetch;
    try {
      render(<OriginCard apiBaseUrl={base('design-e8')} token={MOCK_TOKEN} onClose={() => {}} />);
      const withPartner = await screen.findByRole('region', { name: 'สิ่งที่เจ้ามีตอนนี้' });
      const group = await within(withPartner).findByRole('list', { name: 'เพื่อนร่วมทาง' });
      expect(within(group).getAllByRole('listitem')).toHaveLength(1);
      expect(within(withPartner).getByText('เพื่อนร่วมทาง')).toBeTruthy();
    } finally {
      globalThis.fetch = real;
    }
  });

  it('ISK-217_C4_start: the start button closes the card once', async () => {
    const onClose = vi.fn();
    const card = await openCard('design-e8', onClose);
    const start = await within(card).findByRole('button', { name: 'เริ่มวันที่ 1' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(start);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ISK-217_C5_wait_and_astral: the story still being written is a skeleton; an undiscovered astral rift shows the key art', async () => {
    render(<OriginCard apiBaseUrl={base('origin-rare')} token={MOCK_TOKEN} onClose={() => {}} />);
    const card = await screen.findByRole('dialog');
    const story = await waitFor(() => {
      const el = card.querySelector('.origin-card__story');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(story.querySelector('.skeleton')).not.toBeNull();
    expect(within(story).getByText(/AI กำลังเขียนเรื่องการข้ามโลกของคุณ/)).toBeTruthy();
    cleanup();

    const real = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await real(input, init);
      if (!String(input).includes('/api/game/origin')) return res;
      const body = (await res.json()) as { origin: { location: { id: string; name: string } } };
      body.origin.location = { id: 'astral-rift', name: 'รอยแยกดวงดาว' };
      return Response.json(body);
    }) as typeof fetch;
    try {
      render(<OriginCard apiBaseUrl={base('design-e8')} token={MOCK_TOKEN} onClose={() => {}} />);
      const dialog = await screen.findByRole('dialog', { name: NAME });
      const img = within(dialog).getByRole('img', { name: 'รอยแยกดวงดาว' });
      expect(img.getAttribute('src')).toBe(keyart);
      expect(img.getAttribute('src')).not.toMatch(/astral/);
    } finally {
      globalThis.fetch = real;
    }
  });
});
