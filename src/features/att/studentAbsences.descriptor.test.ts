import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { studentAbsencesDescriptor, type StudentAbsence } from './studentAbsences';

const row = {"id":"id-1","code":"ABS-000001","registrationCode":"R-1","studentName":"Asha Verma","className":"Class 5","reason":"Fever","firstDayAway":"2026-07-01","lastDayAway":"2026-07-03","stage":"reported","reportedBy":"Mother","studentId":"s1","excuseRequested":true,"note":null} as StudentAbsence;

describe('studentAbsences descriptor', () => {
  it('uses the att.student_absences permissions and the /student-absences endpoint', () => {
    expect(studentAbsencesDescriptor.endpoint).toBe('/student-absences');
    expect(Object.values(studentAbsencesDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `att.student_absences.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = studentAbsencesDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(studentAbsencesDescriptor.toInput(blankValues(studentAbsencesDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(studentAbsencesDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(studentAbsencesDescriptor.toInput(studentAbsencesDescriptor.toForm(row))).toMatchObject({"studentId":"s1","reason":"Fever","firstDayAway":"2026-07-01"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of studentAbsencesDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof StudentAbsence] ?? '')).not.toBe('undefined');
    expect(studentAbsencesDescriptor.label(row)).toBe(row.code);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.student_absences?.permission).toBe('att.student_absences.view');
    expect(registry.student_absences?.web?.path).toBe('/student-absences');
    expect(NAV_ICONS.student_absences).toBeDefined();
  });
});
