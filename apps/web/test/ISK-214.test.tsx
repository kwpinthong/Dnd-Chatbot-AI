// ISK-214: character step 1 as the board UI-E5 (and the phone page): stepper, the 'ตัวตน' panel, the avatar panel, the looks panel with sex / age, the preview card on the right.
import { AVATAR_PRESETS } from '@isekai/protocol';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterScreen, type CharacterInitial } from '../src/CharacterScreen.tsx';
import { Gallery } from '../src/dev/Gallery.tsx';
import { installMock, MOCK_TOKEN, mockBaseUrl } from '../src/mock/install.ts';
import { COMPACT_QUERY } from '../src/play/chat/useCompact.ts';
import { uiText } from '../src/ui/strings.ts';

const noop = () => {};
let uninstall: () => void;
let cell = 0;
const base = (scenario: string) => mockBaseUrl(scenario, `i214-${++cell}`);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  uninstall = installMock({ timeScale: 0.01, latencyMs: 0 });
});
afterEach(() => {
  cleanup();
  uninstall();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const alt = (id: string) => AVATAR_PRESETS.find((p) => p.id === id)!.alt;
const GROUPS = ['เพศ', 'อายุ', 'สีผม', 'ทรงผม', 'ดวงตา', 'รูปร่าง', 'ชุด', 'จุดเด่น'] as const;
const group = (name: string) => screen.getByRole('group', { name });
const pressedIn = (name: string) => within(group(name)).queryAllByRole('button', { pressed: true }).map((b) => b.textContent);
const chip = (category: string, label: string) => fireEvent.click(within(group(category)).getByRole('button', { name: label }));
const aside = () => screen.getByRole('complementary', { name: 'สรุปตัวละคร' });
const description = () => within(aside()).getByTestId('char-description').textContent ?? '';
const compact = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === COMPACT_QUERY, addEventListener: noop, removeEventListener: noop }));

async function openE5() {
  render(<Gallery search="?screen=character&scenario=design-e5&bare=1" />);
  await screen.findByRole('group', { name: 'จุดเด่น' });
}

const initialLooks = (traits: CharacterInitial['looks']['traits']): CharacterInitial => ({ step: 0, name: 'ลิน', personality: 'ช่างสังเกต พูดน้อย', looks: { avatarId: 'avatar-03', traits, extra: '' } });
const ALL_BUT_FEATURE = { sex: 'male', age: 'teen', hairColor: 'black', hairStyle: 'ponytail', eyes: 'brown', build: 'tall', outfit: 'leather' };
const posts = (spy: { mock: { calls: unknown[][] } }, method: 'POST' | 'PUT') =>
  spy.mock.calls.filter(([input, init]) => String(input).endsWith('/api/game/character') && String((init as RequestInit | undefined)?.method) === method);

describe('ISK-214', () => {
  it('ISK-214_C1_design_e5_page: stepper step 1, 12 avatars in the panel, avatar-01 checked, the card says ไค + ชาย…', async () => {
    await openE5();
    expect(document.querySelector('.stepper [aria-current="step"]')?.textContent).toMatch(/ตัวตน/);
    const panel = screen.getByRole('region', { name: 'เลือกหน้าตา' });
    const radios = within(panel).getAllByRole('radio');
    expect(radios).toHaveLength(12);
    expect(radios[0]!.getAttribute('aria-checked')).toBe('true');
    expect(radios.slice(1).every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(within(panel).getByRole('radio', { name: alt('avatar-01') })).toBe(radios[0]);
    expect(within(aside()).getByRole('heading', { name: 'ไค' })).toBeTruthy();
    expect(description().startsWith('ชาย')).toBe(true);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('เจ้าคือใครในโลกนี้');
    expect(within(aside()).getByRole('button', { name: 'ถัดไป: ของติดตัว' })).toBeTruthy();
  });

  it('ISK-214_C2_chips_drive_the_card: หญิง, ยาว, สุ่ม picks every category', async () => {
    await openE5();
    expect(pressedIn('เพศ')).toEqual(['ชาย']);
    chip('เพศ', 'หญิง');
    expect(pressedIn('เพศ')).toEqual(['หญิง']);
    expect(description().startsWith('หญิง')).toBe(true);
    expect(description()).not.toContain('ชาย');
    chip('ทรงผม', 'ยาว');
    expect(description()).toContain('ยาว');
    fireEvent.click(screen.getByRole('button', { name: 'สุ่ม' }));
    for (const name of GROUPS) expect(pressedIn(name), name).toHaveLength(1);
  });

  it('ISK-214_C3_missing_feature_blocks_next, a complete form PUTs sex + age with the old fields', async () => {
    // a looks without a feature: the line, the button off, nothing sent
    const spy = vi.spyOn(globalThis, 'fetch');
    render(<CharacterScreen apiBaseUrl={base('no-character')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} initial={initialLooks(ALL_BUT_FEATURE)} />);
    await screen.findByRole('group', { name: 'จุดเด่น' });
    expect(screen.getByText('ยังไม่ได้เลือกจุดเด่น')).toBeTruthy();
    const next = within(aside()).getByRole('button', { name: 'ถัดไป: ของติดตัว' });
    expect(next.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(next);
    expect(posts(spy, 'POST')).toHaveLength(0);
    expect(posts(spy, 'PUT')).toHaveLength(0);
    expect(screen.getByText('ยังไม่เลือกจุดเด่น')).toBeTruthy();
    expect(screen.getByText('ขั้นที่ 1 / 3')).toBeTruthy();
    expect(screen.queryByText('ขั้นที่ 2 / 3')).toBeNull();
    chip('จุดเด่น', 'ไม่มี');
    expect(screen.queryByText('ยังไม่ได้เลือกจุดเด่น')).toBeNull();
    expect(next.getAttribute('aria-disabled')).not.toBe('true');
    cleanup();

    // a saved character: pick sex + age, next → PUT with both and every old chip
    const put = vi.spyOn(globalThis, 'fetch');
    render(<CharacterScreen apiBaseUrl={base('loot-loading')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} initial={initialLooks({})} />);
    await screen.findByRole('group', { name: 'จุดเด่น' });
    await waitFor(() => expect((screen.getByLabelText('ชื่อจริง') as HTMLInputElement).value).not.toBe(''));
    chip('เพศ', 'ชาย');
    chip('อายุ', 'วัยรุ่น');
    fireEvent.click(within(aside()).getByRole('button', { name: 'ถัดไป: ของติดตัว' }));
    expect(await screen.findByText('ขั้นที่ 2 / 3')).toBeTruthy();
    const sent = posts(put, 'PUT');
    expect(sent).toHaveLength(1);
    const body = JSON.parse(String((sent[0]![1] as RequestInit).body)) as { appearanceTraits: Record<string, string> };
    expect(body.appearanceTraits.sex).toBe('male');
    expect(body.appearanceTraits.age).toBe('teen');
    for (const key of ['hairColor', 'hairStyle', 'eyes', 'build', 'outfit', 'feature']) expect(typeof body.appearanceTraits[key], key).toBe('string');
  });

  it('ISK-214_C4_states: loading / error boxes sit in the looks panel, extra_forbidden under เพิ่มเติม, an old character has no sex / age chip and can go on', async () => {
    render(<CharacterScreen apiBaseUrl={base('looks-loading')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} />);
    await screen.findByLabelText('ชื่อจริง');
    expect(within(screen.getByRole('region', { name: 'ลักษณะ' })).getByRole('status', { name: 'กำลังโหลดตัวเลือกหน้าตา…' })).toBeTruthy();
    cleanup();

    render(<CharacterScreen apiBaseUrl={base('looks-error')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} />);
    await screen.findByLabelText('ชื่อจริง');
    const failed = await within(screen.getByRole('region', { name: 'ลักษณะ' })).findByRole('alert');
    expect(failed.textContent).toContain('โหลดตัวเลือกหน้าตาไม่ได้');
    cleanup();

    render(<CharacterScreen apiBaseUrl={base('personality-error')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} />);
    const me = await screen.findByRole('region', { name: 'ตัวตน' });
    const roll = within(me).getByRole('button', { name: 'สุ่มบุคลิก' }) as HTMLButtonElement;
    await waitFor(() => expect(document.getElementById(roll.getAttribute('aria-describedby') ?? '')?.textContent).toBe('โหลดคลังบุคลิกไม่ได้'));
    expect(roll.disabled).toBe(true);
    cleanup();

    render(<CharacterScreen apiBaseUrl={base('looks-extra-forbidden')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} />);
    await screen.findByRole('group', { name: 'จุดเด่น' });
    fireEvent.change(screen.getByLabelText('ชื่อจริง'), { target: { value: 'ลิน' } });
    fireEvent.change(screen.getByLabelText('บุคลิก'), { target: { value: 'ช่างสังเกต' } });
    fireEvent.click(screen.getByRole('radio', { name: alt('avatar-03') }));
    fireEvent.change(screen.getByLabelText('รายละเอียดเพิ่มเติม'), { target: { value: 'เพื่อนของมัลคอล์ม' } });
    fireEvent.click(within(aside()).getByRole('button', { name: 'ถัดไป: ของติดตัว' }));
    const field = (screen.getByLabelText('รายละเอียดเพิ่มเติม') as HTMLElement).closest('.field') as HTMLElement;
    expect((await within(field).findByRole('alert')).textContent).toContain('ใส่ชื่อ NPC');
    cleanup();

    // a character made before ISK-234: avatar + the six chips, no sex / age → no chip pressed there, next is open
    render(<CharacterScreen apiBaseUrl={base('no-character')} token={MOCK_TOKEN} onBack={noop} onSessionLost={noop} initial={initialLooks({ hairColor: 'black', hairStyle: 'ponytail', eyes: 'brown', build: 'tall', outfit: 'leather', feature: 'scar' })} />);
    await screen.findByRole('group', { name: 'เพศ' });
    expect(pressedIn('เพศ')).toEqual([]);
    expect(pressedIn('อายุ')).toEqual([]);
    expect(within(aside()).getByRole('button', { name: 'ถัดไป: ของติดตัว' }).getAttribute('aria-disabled')).not.toBe('true');
    fireEvent.click(within(aside()).getByRole('button', { name: 'ถัดไป: ของติดตัว' }));
    expect(await screen.findByText('ขั้นที่ 2 / 3')).toBeTruthy();
  });

  it('ISK-214_C10_avatar_05: checked, the big picture follows (src + alt)', async () => {
    await openE5();
    const panel = screen.getByRole('region', { name: 'เลือกหน้าตา' });
    const five = within(panel).getByRole('radio', { name: alt('avatar-05') });
    const one = within(panel).getByRole('radio', { name: alt('avatar-01') });
    expect(within(aside()).getByRole('img', { name: alt('avatar-01') })).toBeTruthy();
    fireEvent.click(five);
    expect(five.getAttribute('aria-checked')).toBe('true');
    expect(one.getAttribute('aria-checked')).toBe('false');
    const big = within(aside()).getByRole('img', { name: alt('avatar-05') });
    expect(big.getAttribute('src')).toBe(five.querySelector('img')!.getAttribute('src'));
    expect(big.getAttribute('alt')).toBe(five.querySelector('img')!.getAttribute('alt'));
  });

  it('ISK-214_C11_phone_sheet: แก้ลักษณะ opens a sheet with 8 rows; ยาว chosen and closed shows in the summary chips', async () => {
    compact();
    render(<Gallery search="?screen=character&scenario=design-e5&bare=1" />);
    const open = await screen.findByRole('button', { name: 'แก้ลักษณะ' });
    expect(screen.queryByRole('group', { name: 'ทรงผม' })).toBeNull();
    const summary = within(screen.getByRole('region', { name: 'ลักษณะ' })).getByRole('list', { name: 'ลักษณะที่เลือกไว้' });
    expect(within(summary).queryByText('ยาว')).toBeNull();
    fireEvent.click(open);
    const sheet = await screen.findByRole('dialog', { name: 'แก้ลักษณะ' });
    for (const name of GROUPS) expect(within(sheet).getByRole('group', { name }), name).toBeTruthy();
    expect(within(sheet).getAllByRole('group')).toHaveLength(8);
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'ทรงผม' })).getByRole('button', { name: 'ยาว' }));
    fireEvent.click(within(sheet).getByRole('button', { name: uiText.sheet.close }));
    expect(screen.queryByRole('dialog', { name: 'แก้ลักษณะ' })).toBeNull();
    expect(within(summary).getByText('ยาว')).toBeTruthy();
  });

  it('ISK-214_C12_counter_and_silver: 24 a → 24/80; เงิน pressed and in the card', async () => {
    await openE5();
    fireEvent.change(screen.getByLabelText('รายละเอียดเพิ่มเติม'), { target: { value: 'a'.repeat(24) } });
    expect(screen.getByText('24/80')).toBeTruthy();
    expect(description()).toContain('a'.repeat(24));
    expect(description()).not.toContain('เงิน');
    chip('สีผม', 'เงิน');
    expect(pressedIn('สีผม')).toEqual(['เงิน']);
    expect(within(group('สีผม')).getByRole('button', { name: 'เงิน' }).getAttribute('aria-pressed')).toBe('true');
    expect(description()).toContain('เงิน');
  });
});
