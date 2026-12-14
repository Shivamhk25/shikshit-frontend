import { decimalValue, type CrudDescriptor, type FilterDef, type FormValues, type Tone } from '../../crud/descriptor';
import { formatDate } from '../adm/dates';

export interface Assignment {
  id: string;
  code: string;
  classSectionId: string;
  yearId: string;
  yearName: string;
  className: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  title: string;
  assignmentType: 'homework' | 'classwork' | 'project' | 'other';
  instructions: string | null;
  assignedOn: string;
  dueOn: string;
  maxScore: number | null;
  allowLate: boolean;
  allowChanges: boolean;
  lifecycle: 'draft' | 'published' | 'closed';
  submissionCount: number;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export const ASSIGNMENT_TYPES = [
  { value: 'homework', label: 'Homework' },
  { value: 'classwork', label: 'Classwork' },
  { value: 'project', label: 'Project' },
  { value: 'other', label: 'Other' },
];
export const LIFECYCLES = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'closed', label: 'Closed' },
];
const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

/**
 * The filters assignment insights (ASG-01) sends with its drill-down links, so the list shows exactly what a figure
 * counted. Shared by the assignments and submissions lists.
 */
export const INSIGHT_FILTERS: FilterDef[] = [
  { key: 'yearId', label: 'Academic years', kind: 'select', remote: { endpoint: '/academic-years', value: 'id', label: 'name' } },
  { key: 'subjectId', label: 'Subjects', kind: 'select', remote: { endpoint: '/subjects', value: 'id', label: 'name' } },
  { key: 'dueFrom', label: 'Due from', kind: 'date' },
  { key: 'dueTo', label: 'Due to', kind: 'date' },
  { key: 'counted', label: 'Counted in insights', kind: 'toggle' },
];

const labelOf = (list: { value: string; label: string }[], v: string | null) => list.find((t) => t.value === v)?.label ?? '—';

/** Draft is still being written (amber), published is set for the class (green), closed takes no more work (grey). */
export function lifecycleTone(v: string): Tone {
  return v === 'published' ? 'success' : v === 'draft' ? 'warning' : 'neutral';
}

/** "Class 5 A (2026-27)" for a class section, from an assignment or a /class-section-mappings row. */
export function sectionLabel(r: Record<string, unknown>): string {
  const name = [r.className, r.sectionName].filter(Boolean).join(' ');
  return r.yearName ? `${name} (${String(r.yearName)})` : name;
}

/** A score as people write it: 8.5, 10, 7.25. */
export function formatScore(v: number | null): string {
  return v === null || v === undefined ? '—' : String(Math.round(v * 100) / 100);
}

/** Today in India, the default for a date the school records. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;

/**
 * ASG-02 Assignments. Hand-written (not from scripts/gen_screen.mjs) because the class-section picker builds its label
 * from several fields and offers a teacher only their own sections, and the score is a checked decimal.
 */
export const assignmentsDescriptor: CrudDescriptor<Assignment> = {
  singular: 'assignment',
  title: 'Assignments',
  endpoint: '/assignments',
  permissions: { view: 'asg.assignments.view', create: 'asg.assignments.create', edit: 'asg.assignments.edit', delete: 'asg.assignments.delete' },
  defaultSort: '-dueOn',
  searchPlaceholder: 'Search by number or title',
  label: (r) => `${r.code} ${r.title}`,
  columns: [
    { key: 'code', label: 'Number', sort: 'code' },
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'classSectionId', label: 'Class', render: (r) => `${r.className} ${r.sectionName}` },
    { key: 'subjectName', label: 'Subject', sort: 'subjectName' },
    { key: 'teacherName', label: 'Teacher' },
    { key: 'dueOn', label: 'Due', sort: 'dueOn', render: (r) => formatDate(r.dueOn) },
    { key: 'maxScore', label: 'Max score', render: (r) => formatScore(r.maxScore) },
    { key: 'submissionCount', label: 'Handed in', render: (r) => String(r.submissionCount) },
    { key: 'lifecycle', label: 'Stage', sort: 'lifecycle', render: (r) => labelOf(LIFECYCLES, r.lifecycle), tone: (r) => lifecycleTone(r.lifecycle) },
  ],
  filters: [
    { key: 'lifecycle', label: 'Stages', kind: 'select', options: LIFECYCLES },
    { key: 'assignmentType', label: 'Types', kind: 'select', options: ASSIGNMENT_TYPES },
    { key: 'status', label: 'Statuses', kind: 'select', options: STATUSES },
    { key: 'classSectionId', label: 'Classes', kind: 'select', remote: { endpoint: '/class-section-mappings', value: 'id', label: 'className', format: sectionLabel, sectionScoped: 'asg.assignments' } },
    ...INSIGHT_FILTERS,
    // Insights links a teacher's row here; only the assignments list takes a teacher.
    { key: 'teacherId', label: 'Teacher', kind: 'link' },
  ],
  rowLinks: [
    { key: 'submissions', label: 'Submissions', permission: 'asg.assignment_submissions.view', href: (r) => `/assignment-submissions?q=${encodeURIComponent(r.code)}` },
  ],
  fields: [
    {
      key: 'classSectionId',
      label: 'Class section',
      kind: 'select',
      required: true,
      hint: 'Sets the year, class and section. It cannot change once work is recorded.',
      remote: { endpoint: '/class-section-mappings', value: 'id', label: 'className', format: sectionLabel, sectionScoped: 'asg.assignments' },
    },
    { key: 'subjectId', label: 'Subject', kind: 'select', required: true, remote: { endpoint: '/subjects', value: 'id', label: 'name' } },
    {
      key: 'teacherId',
      label: 'Teacher',
      kind: 'select',
      required: true,
      remote: { endpoint: '/colleagues', value: 'id', label: 'displayName', detail: 'label', search: true, minChars: 2, currentLabel: 'teacherName' },
    },
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 200 },
    { key: 'assignmentType', label: 'Type', kind: 'select', required: true, defaultValue: 'homework', options: ASSIGNMENT_TYPES },
    { key: 'instructions', label: 'Instructions', kind: 'textarea', maxLength: 4000 },
    { key: 'assignedOn', label: 'Assigned on', kind: 'date', required: true, defaultValue: todayInIndia, hint: 'Inside the academic year of the class section.' },
    { key: 'dueOn', label: 'Due on', kind: 'date', required: true, hint: 'Not before the assigned date.' },
    { key: 'maxScore', label: 'Maximum score', kind: 'decimal', min: 0.01, max: 99999.99, places: 2, hint: 'Leave empty when the work is not scored. Up to two decimals, for example 10 or 7.5.' },
    { key: 'allowLate', label: 'Students may hand in after the due date', kind: 'checkbox', defaultValue: false },
    { key: 'allowChanges', label: 'Students may change their work after handing it in', kind: 'checkbox', defaultValue: false },
    {
      key: 'lifecycle',
      label: 'Stage',
      kind: 'select',
      required: true,
      defaultValue: 'draft',
      options: LIFECYCLES,
      hint: 'Draft while you write it, published when it is set for the class, closed when no more work is taken.',
    },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: STATUSES },
  ],
  toForm: (r): FormValues => ({
    classSectionId: r.classSectionId,
    subjectId: r.subjectId,
    teacherId: r.teacherId,
    title: r.title,
    assignmentType: r.assignmentType,
    instructions: r.instructions ?? '',
    assignedOn: r.assignedOn,
    dueOn: r.dueOn,
    maxScore: r.maxScore === null ? '' : formatScore(r.maxScore),
    allowLate: r.allowLate,
    allowChanges: r.allowChanges,
    lifecycle: r.lifecycle,
    status: r.status,
  }),
  toInput: (v) => ({
    classSectionId: text(v.classSectionId),
    subjectId: text(v.subjectId),
    teacherId: text(v.teacherId),
    title: text(v.title),
    assignmentType: text(v.assignmentType) || 'homework',
    instructions: orNull(v.instructions),
    assignedOn: text(v.assignedOn),
    dueOn: text(v.dueOn),
    maxScore: decimalValue(v.maxScore),
    allowLate: v.allowLate === true,
    allowChanges: v.allowChanges === true,
    lifecycle: text(v.lifecycle) || 'draft',
    status: text(v.status) || 'active',
  }),
};
