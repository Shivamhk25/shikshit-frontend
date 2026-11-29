import { describe, expect, it } from 'vitest';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { changedItems, draftProblem, shownAmount, structureCsv, type FeeStructure, type FeeStructureRow } from './structures';

const row = (id: string, amount: number | null): FeeStructureRow => ({ feeTypeId: id, feeTypeCode: id.toUpperCase(), feeTypeName: `Fee ${id}`, categoryName: 'Tuition', frequency: 'monthly', status: 'active', amount });
const rows = [row('a', 250000), row('b', null), row('c', 120000)];

describe('fee structures', () => {
  it('shows saved amounts in rupees until the person types', () => {
    expect(shownAmount(rows[0], {})).toBe('2500');
    expect(shownAmount(rows[1], {})).toBe('');
    expect(shownAmount(rows[0], { a: '2600.5' })).toBe('2600.5');
  });
  it('sends only what changed: new, changed and cleared amounts, in paise', () => {
    expect(changedItems(rows, {})).toEqual([]);
    expect(changedItems(rows, { a: '2500', b: '' })).toEqual([]);
    expect(changedItems(rows, { a: '2600.50', b: '1000', c: '' })).toEqual([
      { feeTypeId: 'a', amount: 260050 },
      { feeTypeId: 'b', amount: 100000 },
      { feeTypeId: 'c', amount: null },
    ]);
  });
  it('flags amounts that cannot be sent', () => {
    expect(draftProblem('')).toBe('');
    expect(draftProblem('12.5')).toBe('');
    expect(draftProblem('abc')).toMatch(/number/);
    expect(draftProblem('0')).toMatch(/above zero/);
  });
  it('exports the class in rupees', () => {
    const s: FeeStructure = { yearId: 'y', yearName: '2026-27', classId: 'c', className: 'Class 5', currency: 'INR', total: 370000, rows };
    const csv = structureCsv(s);
    expect(csv).toContain('Fee a,A,Tuition,Monthly,2500,Yes');
    expect(csv).toContain('Fee b,B,Tuition,Monthly,,No');
    expect(csv).toContain('Total,,,,3700,');
  });
  it('is a web-only screen behind its permission', () => {
    expect(registry.fee_structures).toMatchObject({ permission: 'fee.fee_structures.view', parity: 'Web-only', web: { path: '/fee-structures' } });
    expect(NAV_ICONS.fee_structures).toBeDefined();
  });
});
