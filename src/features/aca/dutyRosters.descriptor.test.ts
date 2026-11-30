import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { dutyRostersDescriptor, type DutyRoster } from './dutyRosters';

const row = {"id":"id-1","code":"GATE-MON","title":"Monday gate rota","dutyTypeId":"dutyTypes1","dutyTypeName":"Morning gate duty","repeats":"weekly","weekday":"monday","dayOfMonth":null,"fromDate":"2026-07-01","untilDate":"2027-03-31","startTime":"07:30","endTime":"08:10","includeClosedDays":false,"notes":null,"status":"active"} as DutyRoster;

describe('dutyRosters descriptor', () => {
  it('uses the aca.duty_rosters permissions and the /duty-rosters endpoint', () => {
    expect(dutyRostersDescriptor.endpoint).toBe('/duty-rosters');
    expect(Object.values(dutyRostersDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `aca.duty_rosters.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = dutyRostersDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(dutyRostersDescriptor.toInput(blankValues(dutyRostersDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(dutyRostersDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(dutyRostersDescriptor.toInput(dutyRostersDescriptor.toForm(row))).toMatchObject({"code":"GATE-MON","title":"Monday gate rota","dutyTypeId":"dutyTypes1"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of dutyRostersDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof DutyRoster] ?? '')).not.toBe('undefined');
    expect(dutyRostersDescriptor.label(row)).toBe(row.title);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.duty_rosters?.permission).toBe('aca.duty_rosters.view');
    expect(registry.duty_rosters?.web?.path).toBe('/duty-rosters');
    expect(NAV_ICONS.duty_rosters).toBeDefined();
  });
});
