import { ListOrdered } from 'lucide-react';
import type { ColumnDef, CrudDescriptor, FormValues } from '../../crud/descriptor';
import { STATUS_OPTIONS, formatDate, intOrNull, orNull, text } from '../aca/structure';
import { bpsToPercent, formatBps, percentToBps } from './percent';

/** Descriptors for EXM-10 Examination types, EXM-07 Grade scales (with their bands) and EXM-02 Examinations. */

const statusColumn = { key: 'status', label: 'Status', render: (r: { status: string }) => (r.status === 'active' ? 'Active' : 'Inactive') };
const statusFilter = { key: 'status', label: 'Status', kind: 'select' as const, options: STATUS_OPTIONS };

// ---- examination types (EXM-10)

export interface ExaminationType {
  id: string;
  code: string;
  name: string;
  /** Share in the final result, in basis points (25% = 2500). */
  weightage: number;
  description: string | null;
  status: 'active' | 'inactive';
}

export const examinationTypesDescriptor: CrudDescriptor<ExaminationType> = {
  singular: 'examination type',
  title: 'Examination types',
  endpoint: '/examination-types',
  permissions: { view: 'exm.examination_types.view', create: 'exm.examination_types.create', edit: 'exm.examination_types.edit', delete: 'exm.examination_types.delete' },
  defaultSort: 'name',
  searchPlaceholder: 'Search by name or code',
  label: (r) => r.name,
  filters: [statusFilter],
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'name', label: 'Name', sort: 'name' },
    { key: 'weightage', label: 'Weightage', sort: 'weightage', render: (r) => formatBps(r.weightage) },
    statusColumn,
  ] as ColumnDef<ExaminationType>[],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'name', label: 'Name', kind: 'text', required: true, maxLength: 100 },
    { key: 'weightage', label: 'Weightage (%)', kind: 'number', required: true, min: 0, max: 100, step: 0.01, hint: 'Share of this type in the final result, in percent (0 to 100).' },
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: STATUS_OPTIONS },
  ],
  toForm: (r): FormValues => ({ code: r.code, name: r.name, weightage: bpsToPercent(r.weightage), description: r.description ?? '', status: r.status }),
  toInput: (v) => ({ code: text(v.code), name: text(v.name), weightage: percentToBps(v.weightage), description: orNull(v.description), status: text(v.status) || 'active' }),
};

// ---- grade scales (EXM-07)

export interface GradeScale {
  id: string;
  code: string;
  name: string;
  description: string | null;
  bandCount: number;
  status: 'active' | 'inactive';
}

/** The bands of one scale: the nested list, already filtered to the scale. */
export const bandsHref = (scaleId: string) => `/grade-scales/bands?scaleId=${encodeURIComponent(scaleId)}`;

export const gradeScalesDescriptor: CrudDescriptor<GradeScale> = {
  singular: 'grade scale',
  title: 'Grade scales',
  endpoint: '/grade-scales',
  permissions: { view: 'exm.grade_scales.view', create: 'exm.grade_scales.create', edit: 'exm.grade_scales.edit', delete: 'exm.grade_scales.delete' },
  defaultSort: 'name',
  searchPlaceholder: 'Search by name or code',
  label: (r) => r.name,
  filters: [statusFilter],
  rowLinks: [{ key: 'bands', label: 'Bands', permission: 'exm.grade_scales.view', icon: ListOrdered, href: (r) => bandsHref(r.id) }],
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'name', label: 'Name', sort: 'name' },
    { key: 'bandCount', label: 'Bands', render: (r) => String(r.bandCount) },
    statusColumn,
  ] as ColumnDef<GradeScale>[],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'name', label: 'Name', kind: 'text', required: true, maxLength: 100 },
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: STATUS_OPTIONS },
  ],
  toForm: (r): FormValues => ({ code: r.code, name: r.name, description: r.description ?? '', status: r.status }),
  toInput: (v) => ({ code: text(v.code), name: text(v.name), description: orNull(v.description), status: text(v.status) || 'active' }),
};

export interface GradeScaleBand {
  id: string;
  scaleId: string;
  scaleName: string;
  grade: string;
  /** Basis points, both ends included. */
  minPercent: number;
  maxPercent: number;
  gradePoint: number | null;
  color: string | null;
  remarks: string | null;
}

/** The bands of grade scales. Guarded by the grade scale permissions; reached from a scale's "Bands" link. */
export const gradeBandsDescriptor: CrudDescriptor<GradeScaleBand> = {
  singular: 'band',
  title: 'Grade bands',
  endpoint: '/grade-scale-bands',
  permissions: { view: 'exm.grade_scales.view', create: 'exm.grade_scales.create', edit: 'exm.grade_scales.edit', delete: 'exm.grade_scales.delete' },
  defaultSort: '-minPercent',
  searchPlaceholder: 'Search by grade',
  label: (r) => `${r.grade} (${r.scaleName})`,
  filters: [{ key: 'scaleId', label: 'Grade scale', kind: 'select', remote: { endpoint: '/grade-scales', value: 'id', label: 'name' }, prefill: true }],
  columns: [
    { key: 'scaleName', label: 'Scale' },
    { key: 'grade', label: 'Grade', sort: 'grade' },
    { key: 'minPercent', label: 'From', sort: 'minPercent', render: (r) => formatBps(r.minPercent) },
    { key: 'maxPercent', label: 'To', sort: 'maxPercent', render: (r) => formatBps(r.maxPercent) },
    { key: 'gradePoint', label: 'Grade point', sort: 'gradePoint', render: (r) => (r.gradePoint === null ? '—' : String(r.gradePoint)) },
    { key: 'remarks', label: 'Remarks', render: (r) => r.remarks ?? '—' },
  ] as ColumnDef<GradeScaleBand>[],
  fields: [
    { key: 'scaleId', label: 'Grade scale', kind: 'select', required: true, remote: { endpoint: '/grade-scales', value: 'id', label: 'name' } },
    { key: 'grade', label: 'Grade', kind: 'text', required: true, maxLength: 20, hint: 'Such as A1 or 7. Unique within the scale.' },
    { key: 'minPercent', label: 'From (%)', kind: 'number', required: true, min: 0, max: 100, step: 0.01, hint: 'Lowest percentage for this grade, included.' },
    { key: 'maxPercent', label: 'To (%)', kind: 'number', required: true, min: 0, max: 100, step: 0.01, hint: 'Highest percentage, included. Bands of one scale must not overlap.' },
    { key: 'gradePoint', label: 'Grade point', kind: 'number', min: 0, max: 100, step: 0.01, hint: 'Optional, such as 10 or 3.7.' },
    { key: 'color', label: 'Colour', kind: 'text', maxLength: 7, hint: 'Optional hex colour, such as #2E7D32.' },
    { key: 'remarks', label: 'Remarks', kind: 'textarea', maxLength: 200 },
  ],
  toForm: (r): FormValues => ({
    scaleId: r.scaleId, grade: r.grade, minPercent: bpsToPercent(r.minPercent), maxPercent: bpsToPercent(r.maxPercent), gradePoint: r.gradePoint ?? '', color: r.color ?? '', remarks: r.remarks ?? '',
  }),
  toInput: (v) => ({
    scaleId: text(v.scaleId), grade: text(v.grade), minPercent: percentToBps(v.minPercent), maxPercent: percentToBps(v.maxPercent), gradePoint: intOrNull(v.gradePoint),
    color: orNull(v.color), remarks: orNull(v.remarks),
  }),
};

// ---- examinations (EXM-02)

export interface Examination {
  id: string;
  title: string;
  examinationTypeId: string;
  examinationTypeCode: string;
  examinationTypeName: string;
  termId: string;
  termTitle: string;
  yearId: string;
  yearName: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  teacherId: string | null;
  teacherName: string | null;
  examDate: string;
  startTime: string | null;
  endTime: string | null;
  maxMarks: number;
  passingMarks: number;
}

/** "1 Dec 2026, 09:30–11:00"; the date alone when no time is set. */
export const examWhen = (r: Pick<Examination, 'examDate' | 'startTime' | 'endTime'>) =>
  `${formatDate(r.examDate)}${r.startTime ? `, ${r.startTime}${r.endTime ? `–${r.endTime}` : ''}` : ''}`;

export const examinationsDescriptor: CrudDescriptor<Examination> = {
  singular: 'examination',
  title: 'Examinations',
  endpoint: '/examinations',
  permissions: { view: 'exm.examinations.view', create: 'exm.examinations.create', edit: 'exm.examinations.edit', delete: 'exm.examinations.delete' },
  defaultSort: 'examDate',
  searchPlaceholder: 'Search by title',
  label: (r) => `${r.title} (${r.className} ${r.sectionName}, ${r.subjectName})`,
  filters: [
    { key: 'termId', label: 'Term', kind: 'select', remote: { endpoint: '/academic-terms', value: 'id', label: 'title' } },
    { key: 'examinationTypeId', label: 'Type', kind: 'select', remote: { endpoint: '/examination-types', value: 'id', label: 'name' } },
    { key: 'classId', label: 'Class', kind: 'select', remote: { endpoint: '/classes', value: 'id', label: 'name' } },
    { key: 'subjectId', label: 'Subject', kind: 'select', remote: { endpoint: '/subjects', value: 'id', label: 'name' } },
  ],
  columns: [
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'examinationTypeName', label: 'Type', sort: 'examinationTypeCode' },
    { key: 'termTitle', label: 'Term', sort: 'termTitle' },
    { key: 'className', label: 'Class', sort: 'className', render: (r) => `${r.className}\u00a0·\u00a0${r.sectionName}` },
    { key: 'subjectName', label: 'Subject', sort: 'subjectName' },
    { key: 'examDate', label: 'When', sort: 'examDate', render: examWhen },
    { key: 'maxMarks', label: 'Pass / max', render: (r) => `${r.passingMarks} / ${r.maxMarks}` },
    { key: 'teacherName', label: 'Teacher', render: (r) => r.teacherName ?? '—' },
  ] as ColumnDef<Examination>[],
  fields: [
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 150 },
    { key: 'examinationTypeId', label: 'Examination type', kind: 'select', required: true, hint: 'Only active types take new examinations.', remote: { endpoint: '/examination-types', value: 'id', label: 'name', detail: 'code' } },
    { key: 'termId', label: 'Term', kind: 'select', required: true, hint: 'The examination belongs to the term’s academic year.', remote: { endpoint: '/academic-terms', value: 'id', label: 'title', detail: 'yearName' } },
    { key: 'classId', label: 'Class', kind: 'select', required: true, remote: { endpoint: '/classes', value: 'id', label: 'name' } },
    { key: 'sectionId', label: 'Section', kind: 'select', required: true, hint: 'A section of this class in the term’s academic year.', remote: { endpoint: '/sections', value: 'id', label: 'name' } },
    { key: 'subjectId', label: 'Subject', kind: 'select', required: true, remote: { endpoint: '/subjects', value: 'id', label: 'name' } },
    { key: 'teacherId', label: 'Teacher', kind: 'select', hint: 'Optional. The staff member who sets or invigilates it.', remote: { endpoint: '/colleagues', value: 'id', label: 'displayName', detail: 'label', search: true, minChars: 2, currentLabel: 'teacherName' } },
    { key: 'examDate', label: 'Date', kind: 'date', required: true, hint: 'A day inside the term.' },
    { key: 'startTime', label: 'Starts at', kind: 'time' },
    { key: 'endTime', label: 'Ends at', kind: 'time', hint: 'After the start time; needs a start time.' },
    { key: 'maxMarks', label: 'Maximum marks', kind: 'number', required: true, min: 1, max: 1000 },
    { key: 'passingMarks', label: 'Passing marks', kind: 'number', required: true, min: 0, max: 1000, hint: 'Not above the maximum marks.' },
  ],
  toForm: (r): FormValues => ({
    title: r.title, examinationTypeId: r.examinationTypeId, termId: r.termId, classId: r.classId, sectionId: r.sectionId, subjectId: r.subjectId, teacherId: r.teacherId ?? '',
    examDate: r.examDate, startTime: r.startTime ?? '', endTime: r.endTime ?? '', maxMarks: r.maxMarks, passingMarks: r.passingMarks,
  }),
  toInput: (v) => ({
    title: text(v.title), examinationTypeId: text(v.examinationTypeId), termId: text(v.termId), classId: text(v.classId), sectionId: text(v.sectionId), subjectId: text(v.subjectId),
    teacherId: orNull(v.teacherId), examDate: text(v.examDate), startTime: orNull(v.startTime), endTime: orNull(v.endTime), maxMarks: intOrNull(v.maxMarks), passingMarks: intOrNull(v.passingMarks),
  }),
};
