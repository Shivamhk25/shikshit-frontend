import type { CrudDescriptor, FieldDef, FormValues } from '../../crud/descriptor';
import type { FeeTypeChoice } from './feeLinked';

/**
 * FEE-05 Student fee elections (backend api/openapi/modules/fee-studentfeeelections.yaml): a student opting in to an
 * optional fee type (bus, club) for one academic year. The fee counter bills an optional fee only to students with an
 * active election. The fee type list offers only optional types; one the record already has stays even if it changed.
 * Each school records elections per academic year (default) or per fee schedule (GET /fee-settings); per schedule, an
 * election names the schedule it bills.
 */

export type ElectionScope = 'year' | 'schedule';

export interface FeeSettings {
  electionScope: ElectionScope;
  /** Elections exist, so the scope can no longer change. */
  locked: boolean;
}

export const SCOPE_TEXT: Record<ElectionScope, string> = {
  year: 'Elections are recorded per academic year: one covers every fee schedule of its year.',
  schedule: 'Elections are recorded per fee schedule: each one bills only the schedule it names.',
};

export interface StudentFeeElection {
  id: string;
  studentId: string;
  registrationCode: string;
  studentName: string;
  feeTypeId: string;
  feeTypeCode: string;
  feeTypeName: string;
  yearId: string;
  yearName: string;
  scheduleId?: string | null;
  scheduleName?: string | null;
  electedOn: string;
  note: string | null;
  status: 'active' | 'inactive';
}

export type OptionalFeeType = FeeTypeChoice & { applicability?: string };

/** The fee types offered: optional ones. Inactive ones are kept (marked) so an existing election still shows its type. */
export function electableTypes(types: OptionalFeeType[]): OptionalFeeType[] {
  return types.filter((t) => t.applicability === 'optional');
}

function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();

export function studentFeeElectionsDescriptor(types: OptionalFeeType[], scope: ElectionScope = 'year'): CrudDescriptor<StudentFeeElection> {
  const perSchedule = scope === 'schedule';
  const feeType: FieldDef = {
    key: 'feeTypeId',
    label: 'Optional fee',
    kind: 'select',
    required: true,
    options: electableTypes(types).map((t) => ({ value: t.id, label: `${t.code} — ${t.name}${t.status === 'active' ? '' : ' (inactive)'}` })),
    hint: electableTypes(types).length > 0 ? 'Only fee types whose applicability is “optional” are listed.' : 'No optional fee types yet. Mark a fee type as optional first.',
  };
  return {
    singular: 'fee election',
    title: 'Student fee elections',
    endpoint: '/student-fee-elections',
    permissions: { view: 'fee.student_fee_elections.view', create: 'fee.student_fee_elections.create', edit: 'fee.student_fee_elections.edit', delete: 'fee.student_fee_elections.delete' },
    defaultSort: 'studentName',
    searchPlaceholder: 'Search by student or fee',
    label: (r) => `${r.feeTypeName} for ${r.studentName}`,
    columns: [
      { key: 'studentName', label: 'Student', sort: 'studentName', render: (r) => `${r.studentName} (${r.registrationCode})` },
      { key: 'feeTypeName', label: 'Fee type', sort: 'feeTypeName' },
      { key: 'feeTypeCode', label: 'Fee code' },
      { key: 'yearName', label: 'Year' },
      ...(perSchedule ? [{ key: 'scheduleName' as const, label: 'Fee schedule', render: (r: StudentFeeElection) => r.scheduleName ?? '—' }] : []),
      { key: 'electedOn', label: 'Elected on', sort: 'electedOn' },
      { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
    ],
    filters: [
      { key: 'status', label: 'Status', kind: 'select', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] },
      { key: 'yearId', label: 'Year', kind: 'select', remote: { endpoint: '/academic-years', value: 'id', label: 'name' } },
      ...(perSchedule ? [{ key: 'scheduleId', label: 'Fee schedule', kind: 'select' as const, remote: { endpoint: '/fee-schedules', value: 'id', label: 'name' } }] : []),
    ],
    fields: [
      { key: 'studentId', label: 'Student', kind: 'select', required: true, remote: { endpoint: '/students', value: 'id', label: 'fullName', detail: 'registrationCode', search: true, currentLabel: 'studentName' } },
      feeType,
      { key: 'yearId', label: 'Academic year', kind: 'select', required: true, remote: { endpoint: '/academic-years', value: 'id', label: 'name' } },
      ...(perSchedule
        ? [{ key: 'scheduleId', label: 'Fee schedule', kind: 'select' as const, required: true, remote: { endpoint: '/fee-schedules', value: 'id', label: 'name' }, hint: 'A schedule of the chosen year that bills this fee.' }]
        : []),
      { key: 'electedOn', label: 'Elected on', kind: 'date', required: true, defaultValue: todayInIndia },
      { key: 'note', label: 'Note', kind: 'textarea', maxLength: 500 },
      { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: [{ value: 'active', label: 'Active (billed)' }, { value: 'inactive', label: 'Inactive (not billed)' }] },
    ],
    toForm: (r): FormValues => ({ studentId: r.studentId, feeTypeId: r.feeTypeId, yearId: r.yearId, scheduleId: r.scheduleId ?? '', electedOn: r.electedOn, note: r.note ?? '', status: r.status }),
    toInput: (v) => ({
      studentId: text(v.studentId),
      feeTypeId: text(v.feeTypeId),
      yearId: text(v.yearId),
      scheduleId: perSchedule ? text(v.scheduleId) || null : null,
      electedOn: text(v.electedOn),
      note: text(v.note) || null,
      status: text(v.status) || 'active',
    }),
  };
}
