import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { concessionTypesDescriptor as d, type ConcessionType } from './concessionTypes';
import { formatPaise, formatValue, fromHundredths, toHundredths } from './money';

const row: ConcessionType = { id: 'c1', code: 'STF', name: 'Staff ward', valueType: 'percentage', defaultValue: 1250, currency: 'INR', rteOnly: true, description: null, status: 'active' };

describe('money', () => {
  it('turns rupees and percent into paise and basis points and back', () => {
    expect(toHundredths('125.5')).toBe(12550);
    expect(toHundredths('0.1')).toBe(10);
    expect(toHundredths(12.345)).toBe(1235);
    expect(Number.isNaN(toHundredths(''))).toBe(true);
    expect(fromHundredths(12550)).toBe('125.5');
    expect(fromHundredths(null)).toBe('');
  });
  it('shows amounts as rupees and percentages as percent', () => {
    expect(formatPaise(125050)).toBe('₹1,250.5');
    expect(formatValue('percentage', 1250)).toBe('12.5%');
    expect(formatValue('fixed', 50000)).toBe('₹500');
  });
});

describe('concessionTypes descriptor', () => {
  it('uses the fee.concession_types permissions and the endpoint', () => {
    expect(d.endpoint).toBe('/concession-types');
    expect(Object.values(d.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `fee.concession_types.${a}`));
  });
  it('sends exactly the form fields, with the value in hundredths, and a row round-trips', () => {
    const keys = d.fields.map((f) => f.key).sort();
    expect(Object.keys(d.toInput(blankValues(d.fields))).sort()).toEqual(keys);
    expect(d.toForm(row).defaultValue).toBe('12.5');
    expect(d.toInput(d.toForm(row))).toMatchObject({ valueType: 'percentage', defaultValue: 1250, rteOnly: true, description: null });
    expect(d.columns.find((c) => c.key === 'defaultValue')?.render?.(row)).toBe('12.5%');
  });
  it('is registered with its permission, path and icon', () => {
    expect(registry.concession_types?.web?.path).toBe('/concession-types');
    expect(NAV_ICONS.concession_types).toBeDefined();
  });
});
