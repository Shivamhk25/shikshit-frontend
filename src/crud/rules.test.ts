import { describe, expect, it } from 'vitest';
import { checkRules, type Rule } from './rules';

const rules: Rule[] = [
  { kind: 'together', keys: ['start', 'end'], message: 'both' },
  { kind: 'after', key: 'end', than: 'start', message: 'later' },
  { kind: 'notBefore', key: 'until', than: 'from', message: 'not before' },
  { kind: 'requiredWhen', key: 'weekday', when: { key: 'repeats', equals: 'weekly' }, message: 'weekday' },
];

describe('checkRules', () => {
  it('passes empty optional values and good ones', () => {
    expect(checkRules({ start: '', end: '', until: '', from: '2026-07-01', repeats: 'daily', weekday: '' }, rules)).toEqual({});
    expect(checkRules({ start: '07:30', end: '08:10', until: '2026-07-01', from: '2026-07-01', repeats: 'weekly', weekday: 'monday' }, rules)).toEqual({});
  });

  it('puts the message on the missing half of a pair', () => {
    expect(checkRules({ start: '07:30', end: '' }, rules)).toEqual({ end: 'both' });
    expect(checkRules({ start: ' ', end: '08:10' }, rules)).toEqual({ start: 'both' });
  });

  it('wants an end strictly after the start, and an until on or after the from date', () => {
    expect(checkRules({ start: '08:10', end: '08:10' }, rules)).toEqual({ end: 'later' });
    expect(checkRules({ start: '09:00', end: '08:10' }, rules)).toEqual({ end: 'later' });
    expect(checkRules({ from: '2026-07-01', until: '2026-06-30' }, rules)).toEqual({ until: 'not before' });
  });

  it('asks for a field only while the other field has the given value', () => {
    expect(checkRules({ repeats: 'weekly', weekday: '' }, rules)).toEqual({ weekday: 'weekday' });
    expect(checkRules({ repeats: 'monthly', weekday: '' }, rules)).toEqual({});
  });
});
