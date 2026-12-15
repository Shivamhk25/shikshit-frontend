import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { dutyAssignmentsDescriptor, type DutyAssignment } from './dutyAssignments';

const row = {"id":"id-1","dutyDate":"2026-12-01","dutyTypeId":"dutyTypes1","dutyTypeName":"Morning gate duty","staffUserId":"u2","staffName":"Ravi Nair","startTime":"07:30","endTime":"08:10","remarks":null,"status":"scheduled"} as DutyAssignment;

describe('dutyAssignments descriptor', () => {
  it('uses the aca.duty_assignments permissions and the /duty-assignments endpoint', () => {
    expect(dutyAssignmentsDescriptor.endpoint).toBe('/duty-assignments');
    expect(Object.values(dutyAssignmentsDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `aca.duty_assignments.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = dutyAssignmentsDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(dutyAssignmentsDescriptor.toInput(blankValues(dutyAssignmentsDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(dutyAssignmentsDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(dutyAssignmentsDescriptor.toInput(dutyAssignmentsDescriptor.toForm(row))).toMatchObject({"dutyDate":"2026-12-01","dutyTypeId":"dutyTypes1","staffUserId":"u2"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of dutyAssignmentsDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof DutyAssignment] ?? '')).not.toBe('undefined');
    expect(dutyAssignmentsDescriptor.label(row)).toBe('Morning gate duty for Ravi Nair on 2026-12-01');
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.duty_assignments?.permission).toBe('aca.duty_assignments.view');
    expect(registry.duty_assignments?.web?.path).toBe('/duty-assignments');
    expect(NAV_ICONS.duty_assignments).toBeDefined();
  });
});
