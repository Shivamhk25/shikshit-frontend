import type { ColumnDef, CrudDescriptor, FieldDef, FormValues } from '../../crud/descriptor';

export interface AttendanceRegister {
  id: string;
  code: string;
  yearId: string;
  yearName: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  attendanceDate: string;
}

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();

const remote = (key: string, label: string, endpoint: string): FieldDef => ({ key, label, kind: 'select', required: true, remote: { endpoint, value: 'id', label: 'name' } });

/** ATT-09 Attendance Registers: one sheet per class section per day, numbered by the server (ATR-000001). */
export const attendanceRegistersDescriptor: CrudDescriptor<AttendanceRegister> = {
  singular: 'register',
  title: 'Attendance registers',
  endpoint: '/attendance-registers',
  permissions: { view: 'att.attendance_registers.view', create: 'att.attendance_registers.create', edit: 'att.attendance_registers.edit', delete: 'att.attendance_registers.delete' },
  defaultSort: '-attendanceDate',
  searchPlaceholder: 'Search by number, class or section',
  label: (r) => r.code,
  columns: [
    { key: 'code', label: 'Number', sort: 'code' },
    { key: 'className', label: 'Class', sort: 'className' },
    { key: 'sectionName', label: 'Section', sort: 'sectionName' },
    { key: 'attendanceDate', label: 'Date', sort: 'attendanceDate' },
    { key: 'yearName', label: 'Year' },
  ] as ColumnDef<AttendanceRegister>[],
  fields: [
    remote('yearId', 'Academic year', '/academic-years'),
    remote('classId', 'Class', '/classes'),
    remote('sectionId', 'Section', '/sections'),
    { key: 'attendanceDate', label: 'Date', kind: 'date', required: true, hint: 'A day inside the academic year. A section has one register a day.' },
  ],
  toForm: (r): FormValues => ({ yearId: r.yearId, classId: r.classId, sectionId: r.sectionId, attendanceDate: r.attendanceDate }),
  toInput: (v) => ({ yearId: text(v.yearId), classId: text(v.classId), sectionId: text(v.sectionId), attendanceDate: text(v.attendanceDate) }),
};
