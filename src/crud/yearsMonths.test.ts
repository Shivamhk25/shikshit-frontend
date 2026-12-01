import { describe, expect, it } from 'vitest';
import type { FieldDef } from './descriptor';
import { formatYearsMonths, joinYearsMonths, monthsOrNull, parseYearsMonths, toYearsMonths, yearsMonthsErrors } from './yearsMonths';

describe('years and months', () => {
  it('converts typed years and months to whole months exactly', () => {
    expect(parseYearsMonths('3|6')).toEqual({ months: 42 });
    expect(parseYearsMonths('4|5')).toEqual({ months: 53 });
    expect(parseYearsMonths('3|')).toEqual({ months: 36 });
    expect(parseYearsMonths('|7')).toEqual({ months: 7 });
    expect(parseYearsMonths('0|0')).toEqual({ months: 0 });
    expect(parseYearsMonths('30|0')).toEqual({ months: 360 });
    expect(parseYearsMonths(' 2 | 11 ')).toEqual({ months: 35 });
    expect(parseYearsMonths('')).toEqual({ months: null });
    expect(parseYearsMonths('|')).toEqual({ months: null });
  });

  it('refuses parts that are not whole numbers, and months above 11', () => {
    expect(parseYearsMonths('3.5|0').error).toBe('Enter whole years and months.');
    expect(parseYearsMonths('-1|0').error).toBe('Enter whole years and months.');
    expect(parseYearsMonths('3|1e1').error).toBe('Enter whole years and months.');
    expect(parseYearsMonths('3|12').error).toBe('Months must be from 0 to 11.');
    expect(parseYearsMonths('3|11').error).toBeUndefined();
  });

  it('turns stored months back into the two parts, and round-trips', () => {
    expect(toYearsMonths(42)).toBe('3|6');
    expect(toYearsMonths(48)).toBe('4|0');
    expect(toYearsMonths(0)).toBe('0|0');
    expect(toYearsMonths(null)).toBe('');
    for (const m of [0, 1, 11, 12, 13, 59, 360]) expect(monthsOrNull(toYearsMonths(m))).toBe(m);
    expect(monthsOrNull('')).toBeNull();
  });

  it('keeps what was typed in the form value; empty when both parts are', () => {
    expect(joinYearsMonths('3', '')).toBe('3|');
    expect(joinYearsMonths('', '6')).toBe('|6');
    expect(joinYearsMonths('', '')).toBe('');
  });

  it('reads as years and months', () => {
    expect(formatYearsMonths(42)).toBe('3 y 6 m');
    expect(formatYearsMonths(53)).toBe('4 y 5 m');
    expect(formatYearsMonths(48)).toBe('4 y');
    expect(formatYearsMonths(5)).toBe('5 m');
    expect(formatYearsMonths(0)).toBe('0 m');
  });

  it('reports errors only for years-and-months fields, under their own key', () => {
    const fields: FieldDef[] = [
      { key: 'minAgeMonths', label: 'Youngest age', kind: 'yearsMonths' },
      { key: 'maxAgeMonths', label: 'Oldest age', kind: 'yearsMonths' },
      { key: 'note', label: 'Note', kind: 'text' },
    ];
    expect(yearsMonthsErrors(fields, { minAgeMonths: '3|6', maxAgeMonths: '', note: '1.5|x' })).toEqual({});
    expect(yearsMonthsErrors(fields, { minAgeMonths: '3|6', maxAgeMonths: '4|12', note: '' })).toEqual({ maxAgeMonths: 'Months must be from 0 to 11.' });
  });
});
