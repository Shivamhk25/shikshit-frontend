import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { feeCategoriesDescriptor, type FeeCategory } from './feeCategories';

const row = {"id":"id-1","code":"TUI","name":"Tuition","description":null,"status":"active"} as FeeCategory;

describe('feeCategories descriptor', () => {
  it('uses the fee.fee_category permissions and the /fee-categories endpoint', () => {
    expect(feeCategoriesDescriptor.endpoint).toBe('/fee-categories');
    expect(Object.values(feeCategoriesDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `fee.fee_category.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = feeCategoriesDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(feeCategoriesDescriptor.toInput(blankValues(feeCategoriesDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(feeCategoriesDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(feeCategoriesDescriptor.toInput(feeCategoriesDescriptor.toForm(row))).toMatchObject({"code":"TUI","name":"Tuition","description":null});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of feeCategoriesDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof FeeCategory] ?? '')).not.toBe('undefined');
    expect(feeCategoriesDescriptor.label(row)).toBe(row.name);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.fee_categories?.permission).toBe('fee.fee_category.view');
    expect(registry.fee_categories?.web?.path).toBe('/fee-categories');
    expect(NAV_ICONS.fee_categories).toBeDefined();
  });
});
