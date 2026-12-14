import { describe, expect, it } from 'vitest';
import { joinFieldErrors, JoinRequest, nameKey, normalizeInviteCode } from '../src/index.ts';

const valid = { inviteCode: 'K7Q2MX', name: 'นก' };

describe('JoinRequest (ISK-259: no PIN)', () => {
  it('accepts a name of up to 32 characters', () => {
    expect(JoinRequest.safeParse(valid).success).toBe(true);
    expect(JoinRequest.safeParse({ ...valid, name: 'ก'.repeat(32) }).success).toBe(true);
  });

  // C6: empty name, name over 32, empty code -> rejected, naming the field.
  it.each([
    ['empty name', { name: '' }, 'name'],
    ['name of only spaces', { name: '   ' }, 'name'],
    ['name of 33 characters', { name: 'ก'.repeat(33) }, 'name'],
    ['empty invite code', { inviteCode: ' ' }, 'inviteCode'],
  ])('rejects %s and names the field', (_label, patch, field) => {
    const errors = joinFieldErrors({ ...valid, ...patch });

    expect(Object.keys(errors)).toEqual([field]);
    expect(errors[field as keyof typeof errors]).toMatch(/\S/);
  });

  it('names every wrong field at once, in Thai', () => {
    const errors = joinFieldErrors({ inviteCode: '', name: '' });

    expect(errors).toEqual({ inviteCode: 'กรุณาใส่โค้ดเกม', name: 'กรุณาใส่ชื่อผู้เล่น' });
  });

  it('an old body with a PIN is read as if it had none', () => {
    const parsed = JoinRequest.parse({ ...valid, pin: '1234' });

    expect(parsed).toEqual(valid);
    expect(joinFieldErrors({ ...valid, pin: 'x' })).toEqual({});
  });

  it('trims the name and folds inner whitespace before checking the length', () => {
    const parsed = JoinRequest.parse({ ...valid, name: `  นก   น้อย  ` });

    expect(parsed.name).toBe('นก น้อย');
  });
});

describe('name and invite code normalisation', () => {
  it('treats names that differ only by case or spacing as the same player', () => {
    expect(nameKey(' Nok  Lee ')).toBe(nameKey('nok lee'));
    expect(nameKey('NOK')).toBe('nok');
  });

  it('reads an invite code without caring about case, spaces or dashes', () => {
    expect(normalizeInviteCode(' k7q-2mx ')).toBe('K7Q2MX');
  });
});
