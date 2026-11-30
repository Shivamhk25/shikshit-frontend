import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { attendanceRegistersDescriptor, type AttendanceRegister } from './attendanceRegisters';

const row = {"id":"id-1","code":"ATR-000001","className":"Class 5","sectionName":"A","attendanceDate":"2026-07-01","yearName":"2026-27","yearId":"y1","classId":"c1","sectionId":"s1"} as AttendanceRegister;

describe('attendanceRegisters descriptor', () => {
  it('uses the att.attendance_registers permissions and the /attendance-registers endpoint', () => {
    expect(attendanceRegistersDescriptor.endpoint).toBe('/attendance-registers');
    expect(Object.values(attendanceRegistersDescriptor.permissions)).toEqual(['view', 'create', 'edit', 'delete'].map((a) => `att.attendance_registers.${a}`));
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const keys = attendanceRegistersDescriptor.fields.map((f) => f.key).sort();
    expect(Object.keys(attendanceRegistersDescriptor.toInput(blankValues(attendanceRegistersDescriptor.fields))).sort()).toEqual(keys);
    expect(Object.keys(attendanceRegistersDescriptor.toForm(row)).sort()).toEqual(keys);
    expect(attendanceRegistersDescriptor.toInput(attendanceRegistersDescriptor.toForm(row))).toMatchObject({"yearId":"y1","classId":"c1","sectionId":"s1"});
  });

  it('shows every column for a row and labels it for the delete question', () => {
    for (const c of attendanceRegistersDescriptor.columns) expect(String(c.render ? c.render(row) : row[c.key as keyof AttendanceRegister] ?? '')).not.toBe('undefined');
    expect(attendanceRegistersDescriptor.label(row)).toBe(row.code);
  });

  it('is registered with its permission, path and icon', () => {
    expect(registry.attendance_registers?.permission).toBe('att.attendance_registers.view');
    expect(registry.attendance_registers?.web?.path).toBe('/attendance-registers');
    expect(NAV_ICONS.attendance_registers).toBeDefined();
  });
});
