import { decimalValue, type CrudDescriptor, type FormValues, type Tone } from '../../crud/descriptor';
import { formatDate } from '../adm/dates';
import { INSIGHT_FILTERS, formatScore, sectionLabel, todayInIndia } from './assignments';

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  assignmentCode: string;
  assignmentTitle: string;
  dueOn: string;
  classSectionId: string;
  yearId: string;
  yearCode: string;
  studentId: string;
  registrationCode: string;
  studentName: string;
  submittedOn: string;
  late: boolean;
  reference: string | null;
  obtainedScore: number | null;
  stage: 'submitted' | 'reviewed' | 'returned';
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

export const STAGES = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'returned', label: 'Returned to redo' },
];

/** Submitted waits for the teacher (blue), reviewed is done (green), returned needs the student again (amber). */
export function stageTone(v: string): Tone {
  return v === 'reviewed' ? 'success' : v === 'returned' ? 'warning' : 'info';
}

/** Late work is flagged in amber; work on time stays quiet. */
export const lateTone = (late: boolean): Tone => (late ? 'warning' : 'neutral');
export const lateLabel = (late: boolean) => (late ? 'Late' : 'On time');

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/**
 * ASG-03 Assignment submissions. Hand-written for the late flag, the checked decimal score and the class filter that
 * offers a teacher only their own sections. Whether work is late is worked out by the server from the due date.
 */
export const submissionsDescriptor: CrudDescriptor<AssignmentSubmission> = {
  singular: 'submission',
  title: 'Assignment submissions',
  endpoint: '/assignment-submissions',
  permissions: {
    view: 'asg.assignment_submissions.view',
    create: 'asg.assignment_submissions.create',
    edit: 'asg.assignment_submissions.edit',
    delete: 'asg.assignment_submissions.delete',
  },
  defaultSort: '-submittedOn',
  searchPlaceholder: 'Search by student, code or assignment',
  label: (r) => `${r.studentName}, ${r.assignmentCode}`,
  columns: [
    { key: 'assignmentCode', label: 'Assignment', sort: 'assignmentCode' },
    { key: 'registrationCode', label: 'Student code' },
    { key: 'studentName', label: 'Student', sort: 'studentName' },
    { key: 'submittedOn', label: 'Handed in', sort: 'submittedOn', render: (r) => formatDate(r.submittedOn) },
    { key: 'late', label: 'Timing', render: (r) => (r.late ? `Late (due ${formatDate(r.dueOn)})` : lateLabel(false)), tone: (r) => lateTone(r.late) },
    { key: 'obtainedScore', label: 'Score', render: (r) => formatScore(r.obtainedScore) },
    { key: 'stage', label: 'Stage', sort: 'stage', render: (r) => STAGES.find((s) => s.value === r.stage)?.label ?? '—', tone: (r) => stageTone(r.stage) },
  ],
  filters: [
    { key: 'stage', label: 'Stages', kind: 'select', options: STAGES },
    { key: 'classSectionId', label: 'Classes', kind: 'select', remote: { endpoint: '/class-section-mappings', value: 'id', label: 'className', format: sectionLabel, sectionScoped: 'asg.assignment_submissions' } },
    { key: 'late', label: 'Late only', kind: 'toggle' },
    ...INSIGHT_FILTERS,
  ],
  fields: [
    {
      key: 'assignmentId',
      label: 'Assignment',
      kind: 'select',
      required: true,
      hint: 'It cannot change once the submission is saved.',
      remote: { endpoint: '/assignments', value: 'id', label: 'title', detail: 'code', search: true, currentLabel: 'assignmentTitle' },
    },
    {
      key: 'studentId',
      label: 'Student',
      kind: 'select',
      required: true,
      hint: 'A student of the assignment’s class section. It cannot change once the submission is saved.',
      remote: { endpoint: '/students', value: 'id', label: 'fullName', detail: 'registrationCode', search: true, currentLabel: 'studentName' },
    },
    { key: 'submittedOn', label: 'Handed in on', kind: 'date', required: true, defaultValue: todayInIndia, hint: 'After the due date, the work is marked late.' },
    { key: 'reference', label: 'Where the work is', kind: 'text', maxLength: 500, hint: 'For example a notebook page or a link.' },
    { key: 'obtainedScore', label: 'Score', kind: 'decimal', min: 0, max: 99999.99, places: 2, hint: 'Only for scored work, and not above its maximum score. Up to two decimals.' },
    { key: 'stage', label: 'Stage', kind: 'select', required: true, defaultValue: 'submitted', options: STAGES },
    { key: 'remarks', label: 'Remarks', kind: 'textarea', maxLength: 1000 },
  ],
  toForm: (r): FormValues => ({
    assignmentId: r.assignmentId,
    studentId: r.studentId,
    submittedOn: r.submittedOn,
    reference: r.reference ?? '',
    obtainedScore: r.obtainedScore === null ? '' : formatScore(r.obtainedScore),
    stage: r.stage,
    remarks: r.remarks ?? '',
  }),
  toInput: (v) => ({
    assignmentId: text(v.assignmentId),
    studentId: text(v.studentId),
    submittedOn: text(v.submittedOn),
    reference: orNull(v.reference),
    obtainedScore: decimalValue(v.obtainedScore),
    stage: text(v.stage) || 'submitted',
    remarks: orNull(v.remarks),
  }),
};
