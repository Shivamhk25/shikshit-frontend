import type { CrudDescriptor, FieldDef, FormValues } from '../../crud/descriptor';
import { formatPaise, formatValue, fromHundredths, toHundredths } from './money';

/**
 * FEE-13 Fee schedules and FEE-14 Late fee rules each list several fee types. The form shows one checkbox per fee type
 * (field key `ft:<id>`); the descriptor is built once the fee types are loaded.
 */

export interface LinkedFeeType {
  id: string;
  code: string;
  name: string;
}

/** A fee type offered as a checkbox; an inactive one is shown so a record that has it keeps it. */
export interface FeeTypeChoice extends LinkedFeeType {
  status: string;
}

export interface FeeSchedule {
  id: string;
  yearId: string;
  yearName: string;
  name: string;
  startDate: string;
  endDate: string;
  dueDate: string;
  feeTypes: LinkedFeeType[];
  status: 'active' | 'inactive';
}

export interface LateFeeRule {
  id: string;
  code: string;
  daysAfterDue: number;
  valueType: 'fixed' | 'percentage';
  value: number;
  maxCap: number | null;
  currency: string;
  description: string | null;
  feeTypes: LinkedFeeType[];
  status: 'active' | 'inactive';
}

const PREFIX = 'ft:';
const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;
const STATUS: FieldDef = { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] };

export function feeTypeFields(types: FeeTypeChoice[]): FieldDef[] {
  return types.map((t) => ({ key: PREFIX + t.id, label: `${t.code} — ${t.name}${t.status === 'active' ? '' : ' (inactive)'}`, kind: 'checkbox', defaultValue: false }));
}

/** The ticked fee types, in the order they are offered. */
export function pickedIds(v: FormValues, types: FeeTypeChoice[]): string[] {
  return types.filter((t) => v[PREFIX + t.id] === true).map((t) => t.id);
}

function ticks(row: { feeTypes: LinkedFeeType[] }, types: FeeTypeChoice[]): FormValues {
  const has = new Set(row.feeTypes.map((f) => f.id));
  return Object.fromEntries(types.map((t) => [PREFIX + t.id, has.has(t.id)]));
}

export const feeTypeNames = (row: { feeTypes: LinkedFeeType[] }) => row.feeTypes.map((f) => f.name).join(', ') || '—';

export function feeSchedulesDescriptor(types: FeeTypeChoice[]): CrudDescriptor<FeeSchedule> {
  return {
    singular: 'fee schedule',
    title: 'Fee schedules',
    endpoint: '/fee-schedules',
    permissions: { view: 'fee.fee_schedules.view', create: 'fee.fee_schedules.create', edit: 'fee.fee_schedules.edit', delete: 'fee.fee_schedules.delete' },
    defaultSort: 'startDate',
    searchPlaceholder: 'Search by name',
    label: (r) => r.name,
    columns: [
      { key: 'name', label: 'Name', sort: 'name' },
      { key: 'startDate', label: 'Start', sort: 'startDate' },
      { key: 'endDate', label: 'End' },
      { key: 'dueDate', label: 'Due date', sort: 'dueDate' },
      { key: 'feeTypes', label: 'Fee types', render: feeTypeNames },
      { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
    ],
    fields: [
      { key: 'yearId', label: 'Academic year', kind: 'select', required: true, remote: { endpoint: '/academic-years', value: 'id', label: 'name' } },
      { key: 'name', label: 'Name', kind: 'text', required: true, maxLength: 100, hint: 'For example Term 1 or April.' },
      { key: 'startDate', label: 'Start', kind: 'date', required: true },
      { key: 'endDate', label: 'End', kind: 'date', required: true },
      { key: 'dueDate', label: 'Due date', kind: 'date', required: true, hint: 'Between the start and the end.' },
      ...feeTypeFields(types),
      STATUS,
    ],
    toForm: (r): FormValues => ({ yearId: r.yearId, name: r.name, startDate: r.startDate, endDate: r.endDate, dueDate: r.dueDate, ...ticks(r, types), status: r.status }),
    toInput: (v) => ({
      yearId: text(v.yearId),
      name: text(v.name),
      startDate: text(v.startDate),
      endDate: text(v.endDate),
      dueDate: text(v.dueDate),
      feeTypeIds: pickedIds(v, types),
      status: text(v.status) || 'active',
    }),
  };
}

export interface StudentConcession {
  id: string;
  studentId: string;
  studentName: string;
  registrationCode: string;
  concessionTypeId: string;
  concessionTypeCode: string;
  concessionTypeName: string;
  valueType: 'fixed' | 'percentage';
  value: number;
  effectiveFrom: string;
  effectiveUntil: string | null;
  note: string | null;
  feeTypes: LinkedFeeType[];
  status: 'active' | 'inactive';
}

/** FEE-03 Student concessions. The value is typed in rupees or percent (the concession type decides) or left empty. */
export function studentConcessionsDescriptor(types: FeeTypeChoice[]): CrudDescriptor<StudentConcession> {
  return {
    singular: 'student concession',
    title: 'Student concessions',
    endpoint: '/student-concessions',
    permissions: { view: 'fee.student_concessions.view', create: 'fee.student_concessions.create', edit: 'fee.student_concessions.edit', delete: 'fee.student_concessions.delete' },
    defaultSort: 'studentName',
    searchPlaceholder: 'Search by student name or code',
    label: (r) => `${r.concessionTypeName} for ${r.studentName}`,
    columns: [
      { key: 'registrationCode', label: 'Student code' },
      { key: 'studentName', label: 'Student', sort: 'studentName' },
      { key: 'concessionTypeCode', label: 'Concession' },
      { key: 'value', label: 'Value', render: (r) => formatValue(r.valueType, r.value) },
      { key: 'effectiveUntil', label: 'Ends', render: (r) => r.effectiveUntil ?? 'Open-ended' },
      { key: 'feeTypes', label: 'Fee types', render: feeTypeNames },
      { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
    ],
    fields: [
      { key: 'studentId', label: 'Student', kind: 'select', required: true, remote: { endpoint: '/students', value: 'id', label: 'fullName', detail: 'registrationCode', search: true, currentLabel: 'studentName' } },
      { key: 'concessionTypeId', label: 'Concession type', kind: 'select', required: true, remote: { endpoint: '/concession-types', value: 'id', label: 'name' } },
      { key: 'value', label: 'Value', kind: 'number', min: 0.01, step: 0.01, hint: 'Rupees for a fixed concession, percent for a percentage. Leave empty to use the type’s default.' },
      { key: 'effectiveFrom', label: 'From', kind: 'date', required: true },
      { key: 'effectiveUntil', label: 'Until', kind: 'date', hint: 'Leave empty if it has no end.' },
      { key: 'note', label: 'Note', kind: 'textarea', maxLength: 500 },
      ...feeTypeFields(types),
      STATUS,
    ],
    toForm: (r): FormValues => ({ studentId: r.studentId, concessionTypeId: r.concessionTypeId, value: fromHundredths(r.value), effectiveFrom: r.effectiveFrom, effectiveUntil: r.effectiveUntil ?? '', note: r.note ?? '', ...ticks(r, types), status: r.status }),
    toInput: (v) => ({
      studentId: text(v.studentId),
      concessionTypeId: text(v.concessionTypeId),
      value: text(v.value) === '' ? null : toHundredths(v.value),
      effectiveFrom: text(v.effectiveFrom),
      effectiveUntil: orNull(v.effectiveUntil),
      note: orNull(v.note),
      feeTypeIds: pickedIds(v, types),
      status: text(v.status) || 'active',
    }),
  };
}

export function lateFeeRulesDescriptor(types: FeeTypeChoice[]): CrudDescriptor<LateFeeRule> {
  return {
    singular: 'late fee rule',
    title: 'Late fee rules',
    endpoint: '/late-fee-rules',
    permissions: { view: 'fee.late_fee_rules.view', create: 'fee.late_fee_rules.create', edit: 'fee.late_fee_rules.edit', delete: 'fee.late_fee_rules.delete' },
    defaultSort: 'daysAfterDue',
    searchPlaceholder: 'Search by code',
    label: (r) => r.code,
    columns: [
      { key: 'code', label: 'Code', sort: 'code' },
      { key: 'daysAfterDue', label: 'Days after due', sort: 'daysAfterDue' },
      { key: 'valueType', label: 'Type', render: (r) => (r.valueType === 'percentage' ? 'Percentage' : 'Fixed amount') },
      { key: 'value', label: 'Value', render: (r) => formatValue(r.valueType, r.value) },
      { key: 'maxCap', label: 'Cap', render: (r) => formatPaise(r.maxCap) },
      { key: 'feeTypes', label: 'Fee types', render: feeTypeNames },
      { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
    ],
    fields: [
      { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
      { key: 'daysAfterDue', label: 'Days after the due date', kind: 'number', required: true, min: 1, max: 365, defaultValue: 10 },
      { key: 'valueType', label: 'Type', kind: 'select', required: true, defaultValue: 'fixed', options: [{ value: 'fixed', label: 'Fixed amount (₹)' }, { value: 'percentage', label: 'Percentage of the due (%)' }] },
      { key: 'value', label: 'Value', kind: 'number', required: true, min: 0.01, step: 0.01, hint: 'In rupees for a fixed amount, in percent (up to 100) for a percentage.' },
      { key: 'maxCap', label: 'Most it can add (₹)', kind: 'number', min: 0.01, step: 0.01, hint: 'Leave empty for no limit.' },
      { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
      ...feeTypeFields(types),
      STATUS,
    ],
    toForm: (r): FormValues => ({ code: r.code, daysAfterDue: r.daysAfterDue, valueType: r.valueType, value: fromHundredths(r.value), maxCap: fromHundredths(r.maxCap), description: r.description ?? '', ...ticks(r, types), status: r.status }),
    toInput: (v) => ({
      code: text(v.code),
      daysAfterDue: Number(v.daysAfterDue),
      valueType: text(v.valueType) || 'fixed',
      value: toHundredths(v.value),
      maxCap: text(v.maxCap) === '' ? null : toHundredths(v.maxCap),
      description: orNull(v.description),
      feeTypeIds: pickedIds(v, types),
      status: text(v.status) || 'active',
    }),
  };
}
