import { GitMerge } from 'lucide-react';
import type { ColumnDef, CrudDescriptor, FormValues } from '../../crud/descriptor';
import { formatYearsMonths, monthsOrNull, toYearsMonths } from '../../crud/yearsMonths';
import { formatDate, intOrNull, orNull, text } from '../aca/structure';
import { PASSING_HINT, examWhen, marksOrNull } from './masters';

/** Descriptors for EXM-03 Entrance exams and EXM-08 Entrance exam mapping (the classes each entrance exam is for). */

const yearFilter = { key: 'yearId', label: 'Academic year', kind: 'select' as const, remote: { endpoint: '/academic-years', value: 'id', label: 'name' } };

// ---- entrance exams (EXM-03)

export interface EntranceExam {
  id: string;
  /** Given by the server (EEX-000045); never typed in. */
  code: string;
  yearId: string;
  yearName: string;
  title: string;
  examDate: string;
  examCentre: string | null;
  /** 24-hour HH:MM, India time. */
  startTime: string;
  endTime: string;
  maxMarks: number;
  /** Up to two decimals (32.5), founder answer A-30 (d). */
  passingMarks: number;
  instructions: string | null;
  /** Classes the exam is mapped to. */
  classCount: number;
}

/** The class mapping of one entrance exam: the mapping screen, already filtered to the exam. */
export const mappingHref = (entranceExamId: string) => `/entrance-exam-mapping?entranceExamId=${encodeURIComponent(entranceExamId)}`;

export const entranceExamsDescriptor: CrudDescriptor<EntranceExam> = {
  singular: 'entrance exam',
  title: 'Entrance exams',
  endpoint: '/entrance-exams',
  permissions: { view: 'exm.entrance_exams.view', create: 'exm.entrance_exams.create', edit: 'exm.entrance_exams.edit', delete: 'exm.entrance_exams.delete' },
  defaultSort: 'examDate',
  searchPlaceholder: 'Search by title, code or centre',
  label: (r) => `${r.title} (${r.code})`,
  filters: [yearFilter],
  // Opening the mapping needs the mapping's own permission, not the exam's.
  rowLinks: [{ key: 'classes', label: 'Classes', permission: 'exm.entrance_exam_mapping.view', icon: GitMerge, href: (r) => mappingHref(r.id) }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'examDate', label: 'When', sort: 'examDate', render: examWhen },
    { key: 'examCentre', label: 'Centre', render: (r) => r.examCentre ?? '—' },
    { key: 'maxMarks', label: 'Pass / max', render: (r) => `${r.passingMarks} / ${r.maxMarks}` },
    { key: 'yearName', label: 'Academic year' },
    { key: 'classCount', label: 'Classes', render: (r) => String(r.classCount) },
  ] as ColumnDef<EntranceExam>[],
  fields: [
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 150 },
    { key: 'yearId', label: 'Academic year', kind: 'select', required: true, hint: 'The year applicants are admitted to.', remote: { endpoint: '/academic-years', value: 'id', label: 'name' } },
    { key: 'examDate', label: 'Date', kind: 'date', required: true, hint: 'May be before the academic year starts.' },
    { key: 'startTime', label: 'Starts at', kind: 'time', required: true },
    { key: 'endTime', label: 'Ends at', kind: 'time', required: true, hint: 'After the start time.' },
    { key: 'examCentre', label: 'Exam centre', kind: 'text', maxLength: 200, hint: 'Optional. Where the exam is held.' },
    { key: 'maxMarks', label: 'Maximum marks', kind: 'number', required: true, min: 1, max: 1000 },
    { key: 'passingMarks', label: 'Passing marks', kind: 'number', required: true, min: 0, max: 1000, step: 0.01, hint: PASSING_HINT },
    { key: 'instructions', label: 'Instructions', kind: 'textarea', maxLength: 2000, hint: 'Optional. What applicants should bring or know.' },
  ],
  toForm: (r): FormValues => ({
    title: r.title, yearId: r.yearId, examDate: r.examDate, startTime: r.startTime, endTime: r.endTime, examCentre: r.examCentre ?? '',
    maxMarks: r.maxMarks, passingMarks: r.passingMarks, instructions: r.instructions ?? '',
  }),
  toInput: (v) => ({
    title: text(v.title), yearId: text(v.yearId), examDate: text(v.examDate), startTime: text(v.startTime), endTime: text(v.endTime), examCentre: orNull(v.examCentre),
    maxMarks: intOrNull(v.maxMarks), passingMarks: marksOrNull(v.passingMarks), instructions: orNull(v.instructions),
  }),
};

// ---- entrance exam mapping (EXM-08)

export interface EntranceExamMapping {
  id: string;
  entranceExamId: string;
  entranceExamCode: string;
  entranceExamTitle: string;
  yearId: string;
  yearName: string;
  classId: string;
  classCode: string;
  className: string;
  /** Founder answer A-34: the age band, in completed months on `ageOnDate`. Both null means any age. */
  minAgeMonths: number | null;
  maxAgeMonths: number | null;
  /** YYYY-MM-DD; set exactly when an age is. */
  ageOnDate: string | null;
}

/** "3 y 6 m – 4 y 5 m on 31 Mar 2027", "At least 3 y on …", "At most 4 y 5 m on …", or "Any age". */
export function ageRange(r: Pick<EntranceExamMapping, 'minAgeMonths' | 'maxAgeMonths' | 'ageOnDate'>): string {
  const { minAgeMonths: min, maxAgeMonths: max } = r;
  if (min === null && max === null) return 'Any age';
  const band = min !== null && max !== null ? `${formatYearsMonths(min)} – ${formatYearsMonths(max)}` : min !== null ? `At least ${formatYearsMonths(min)}` : `At most ${formatYearsMonths(max!)}`;
  return r.ageOnDate ? `${band} on ${formatDate(r.ageOnDate)}` : band;
}

/** Which classes take which entrance exam. Reached from the menu or from an exam's "Classes" link. */
export const entranceExamMappingDescriptor: CrudDescriptor<EntranceExamMapping> = {
  singular: 'class mapping',
  title: 'Entrance exam mapping',
  plural: 'class mappings',
  endpoint: '/entrance-exam-mappings',
  permissions: { view: 'exm.entrance_exam_mapping.view', create: 'exm.entrance_exam_mapping.create', edit: 'exm.entrance_exam_mapping.edit', delete: 'exm.entrance_exam_mapping.delete' },
  defaultSort: 'className',
  searchPlaceholder: 'Search by class or exam',
  label: (r) => `${r.className} for ${r.entranceExamTitle}`,
  filters: [
    { key: 'entranceExamId', label: 'Entrance exam', kind: 'select', remote: { endpoint: '/entrance-exams', value: 'id', label: 'title' }, prefill: true },
    yearFilter,
    { key: 'classId', label: 'Class', kind: 'select', remote: { endpoint: '/classes', value: 'id', label: 'name' } },
  ],
  columns: [
    { key: 'className', label: 'Class', sort: 'className' },
    { key: 'entranceExamTitle', label: 'Entrance exam' },
    { key: 'entranceExamCode', label: 'Exam code', sort: 'entranceExamCode' },
    { key: 'age', label: 'Age', render: ageRange },
    { key: 'yearName', label: 'Academic year' },
  ] as ColumnDef<EntranceExamMapping>[],
  fields: [
    { key: 'entranceExamId', label: 'Entrance exam', kind: 'select', required: true, remote: { endpoint: '/entrance-exams', value: 'id', label: 'title', detail: 'code' } },
    { key: 'classId', label: 'Class', kind: 'select', required: true, hint: 'An active class. Applicants registered for it in the exam’s year take this exam.', remote: { endpoint: '/classes', value: 'id', label: 'name' } },
    { key: 'minAgeMonths', label: 'Youngest age', kind: 'yearsMonths', max: 360, hint: 'Optional. Leave both ages empty for any age.' },
    { key: 'maxAgeMonths', label: 'Oldest age', kind: 'yearsMonths', max: 360, hint: 'Optional. Not below the youngest age.' },
    { key: 'ageOnDate', label: 'Age on', kind: 'date', hint: 'Age is counted in completed months on this date. Needed when an age is given.' },
  ],
  toForm: (r): FormValues => ({
    entranceExamId: r.entranceExamId, classId: r.classId, minAgeMonths: toYearsMonths(r.minAgeMonths), maxAgeMonths: toYearsMonths(r.maxAgeMonths), ageOnDate: r.ageOnDate ?? '',
  }),
  // Update replaces every field, so the age fields are always sent, null when empty.
  toInput: (v) => ({
    entranceExamId: text(v.entranceExamId), classId: text(v.classId), minAgeMonths: monthsOrNull(v.minAgeMonths), maxAgeMonths: monthsOrNull(v.maxAgeMonths), ageOnDate: orNull(v.ageOnDate),
  }),
};
