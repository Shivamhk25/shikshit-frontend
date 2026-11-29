import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { feeTypesDescriptor, type FeeType } from './feeTypes';

const row = {"id":"id-1","code":"TF","name":"Tuition fee","categoryId":"c1","categoryName":"Tuition","frequency":"monthly","applicability":"all","isRefundable":false,"description":null,"status":"active"} as FeeType;

describe('feeTypes descriptor', () => {
  it('uses the fee.fee_types permissions and the /fee-types endpoint', () => {
    expect(feeTypesDescriptor.endpoint).toBe('/fee-types');
    expect(Object.values(feeTypesDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `fee.fee_types.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = feeTypesDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(feeTypesDescriptor.toInput(blankValues(feeTypesDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(feeTypesDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(feeTypesDescriptor.toInput(feeTypesDescriptor.toForm(row))).toMatchObject({"code":"TF","name":"Tuition fee","categoryId":"c1"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of feeTypesDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof FeeType] ?? '')).not.toBe('undefined');
    expect(feeTypesDescriptor.label(row)).toBe(row.name);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.fee_types?.permission).toBe('fee.fee_types.view');
    expect(registry.fee_types?.web?.path).toBe('/fee-types');
    expect(NAV_ICONS.fee_types).toBeDefined();
  });
});
