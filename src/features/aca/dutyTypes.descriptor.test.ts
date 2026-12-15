import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { dutyTypesDescriptor, type DutyType } from './dutyTypes';

const row = {"id":"id-1","code":"GATE","name":"Morning gate duty","staffType":"any","startTime":"07:30","endTime":"08:10","staffNeeded":2,"needsFreePeriod":false,"displayOrder":1,"description":"Greet students at the main gate.","status":"active"} as DutyType;

describe('dutyTypes descriptor', () => {
  it('uses the aca.duty_types permissions and the /duty-types endpoint', () => {
    expect(dutyTypesDescriptor.endpoint).toBe('/duty-types');
    expect(Object.values(dutyTypesDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `aca.duty_types.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = dutyTypesDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(dutyTypesDescriptor.toInput(blankValues(dutyTypesDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(dutyTypesDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(dutyTypesDescriptor.toInput(dutyTypesDescriptor.toForm(row))).toMatchObject({"code":"GATE","name":"Morning gate duty","staffType":"any"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of dutyTypesDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof DutyType] ?? '')).not.toBe('undefined');
    expect(dutyTypesDescriptor.label(row)).toBe(row.name);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.duty_types?.permission).toBe('aca.duty_types.view');
    expect(registry.duty_types?.web?.path).toBe('/duty-types');
    expect(NAV_ICONS.duty_types).toBeDefined();
  });
});
