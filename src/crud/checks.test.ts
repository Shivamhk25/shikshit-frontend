import { describe, expect, it } from 'vitest';
import { checkFields, decimalError, decimalValue, type FieldDef } from './descriptor';
import { sectionLimit } from './scope';

const score: FieldDef = { key: 'score', label: 'Score', kind: 'decimal', min: 0, max: 99999.99, places: 2 };
const maxScore: FieldDef = { ...score, key: 'maxScore', label: 'Maximum score', min: 0.01 };

describe('decimal fields', () => {
  it('accepts scores with up to two decimals inside the range, and empty when optional', () => {
    for (const v of ['0', '8', '8.5', '8.25', '99999.99', '.5', '7.', ' 9.75 ', '']) expect(decimalError(score, v)).toBeNull();
  });

  it('refuses a third decimal place', () => {
    expect(decimalError(score, '8.125')).toBe('Use at most 2 decimal places.');
    expect(decimalError({ ...score, places: 0 }, '8.5')).toBe('Enter a whole number.');
  });

  it('refuses what is not a plain number', () => {
    for (const v of ['abc', '8,5', '1e3', '8.5.1', '--1', '½']) expect(decimalError(score, v)).toBe('Enter a number, for example 8.5.');
  });

  it('keeps the score within its minimum and maximum', () => {
    expect(decimalError(score, '-1')).toBe('Enter 0 or more.');
    expect(decimalError(score, '100000')).toBe('Enter 99999.99 or less.');
    expect(decimalError(maxScore, '0')).toBe('Enter 0.01 or more.');
    expect(decimalError(maxScore, '0.01')).toBeNull();
  });

  it('asks for a required decimal', () => {
    expect(decimalError({ ...score, required: true }, '')).toBe('Enter the score.');
  });

  it('checks only decimal fields, and sends empty as null', () => {
    const fields: FieldDef[] = [score, { key: 'title', label: 'Title', kind: 'text', required: true }];
    expect(checkFields(fields, { score: '1.234', title: '' })).toEqual({ score: 'Use at most 2 decimal places.' });
    expect(checkFields(fields, { score: '1.23', title: '' })).toEqual({});
    expect(decimalValue('')).toBeNull();
    expect(decimalValue(' 7.5 ')).toBe(7.5);
  });
});

describe('section limit', () => {
  const access = (scopes: Record<string, string[]>) => ({ scopesFor: (r: string) => scopes[r] ?? [] });

  it('is the class sections of a teacher whose every scope is a class section', () => {
    expect(sectionLimit(access({ 'asg.assignments': ['class_section:cs1', 'class_section:cs2'] }), 'asg.assignments')).toEqual(new Set(['cs1', 'cs2']));
  });

  it('is no limit for a school-wide grant, even next to a class-section one', () => {
    expect(sectionLimit(access({ 'asg.assignments': ['class_section:cs1', 'tenant'] }), 'asg.assignments')).toBeNull();
  });

  it('hides nothing on a guess: no scopes, or a kind of scope it cannot apply', () => {
    expect(sectionLimit(access({}), 'asg.assignments')).toBeNull();
    expect(sectionLimit(access({ 'asg.assignments': ['class_section:cs1', 'self'] }), 'asg.assignments')).toBeNull();
  });
});
