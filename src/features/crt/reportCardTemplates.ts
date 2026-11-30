import { Copy } from 'lucide-react';
import { joinList, splitList, type CrudDescriptor, type FieldDef, type FormValues } from '../../crud/descriptor';
import { SignaturePicker, TermsPicker } from './ReportCardEditors';

export interface ReportCardTemplate {
  id: string;
  code: string;
  title: string;
  classId: string | null;
  classCode: string | null;
  termIds: string[];
  termCodes: string[];
  showAttendance: boolean;
  showGradeLegend: boolean;
  showStudentPhoto: boolean;
  showBoardLogo: boolean;
  signatures: string[];
  classTeacherBlankLine: boolean;
  printDigitalSignatures: boolean;
  footerNote: string | null;
  description: string | null;
  marksHeading: string | null;
  coScholasticHeading: string | null;
  nonScholasticHeading: string | null;
  status: 'active' | 'inactive';
}

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();
const orNull = (v: string | number | boolean | undefined) => text(v) || null;
const STATUS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const CLASSES = { endpoint: '/classes', value: 'id', label: 'name' };

const toggle = (key: string, label: string, hint?: string): FieldDef => ({ key, label, kind: 'checkbox', defaultValue: false, hint });
const heading = (key: string, label: string, hint: string): FieldDef => ({ key, label, kind: 'text', maxLength: 100, hint });

/**
 * CRT-04 Report card templates: what a report card prints for a class and its terms (attendance, grade legend, photo,
 * board logo), who signs it and in which order, and the plain-text headings and notes. The class and terms are
 * optional (empty means every class, any term); the server checks that the terms are of one academic year. "Copy"
 * makes a new template with every setting under a new code. There is no preview yet (CRT-02 renders report cards).
 */
export const reportCardTemplatesDescriptor: CrudDescriptor<ReportCardTemplate> = {
  singular: 'report card template',
  title: 'Report card templates',
  endpoint: '/report-card-templates',
  permissions: { view: 'crt.report_card_templates.view', create: 'crt.report_card_templates.create', edit: 'crt.report_card_templates.edit', delete: 'crt.report_card_templates.delete' },
  defaultSort: 'title',
  searchPlaceholder: 'Search by title or code',
  label: (r) => r.title,
  filters: [
    { key: 'classId', label: 'Classes', kind: 'select', remote: CLASSES },
    { key: 'status', label: 'Statuses', kind: 'select', options: STATUS },
  ],
  columns: [
    { key: 'code', label: 'Code', sort: 'code' },
    { key: 'title', label: 'Title', sort: 'title' },
    { key: 'classCode', label: 'Class', sort: 'classCode', render: (r) => r.classCode ?? 'All classes' },
    { key: 'termCodes', label: 'Terms', render: (r) => (r.termCodes.length > 0 ? r.termCodes.join(', ') : 'Any term') },
    { key: 'status', label: 'Status', render: (r) => (r.status === 'active' ? 'Active' : 'Inactive') },
  ],
  fields: [
    { key: 'code', label: 'Code', kind: 'text', required: true, maxLength: 20 },
    { key: 'title', label: 'Title', kind: 'text', required: true, maxLength: 150, hint: 'For example Term 1 report card.' },
    { key: 'classId', label: 'Class', kind: 'select', remote: CLASSES, emptyLabel: 'All classes', hint: 'Leave as All classes to use this template for every class.' },
    { key: 'termIds', label: 'Terms', kind: 'custom', editor: TermsPicker, hint: 'Terms of one academic year. Tick none for any term.' },
    toggle('showAttendance', "Print the student's attendance"),
    toggle('showGradeLegend', 'Print the grade legend'),
    toggle('showStudentPhoto', "Print the student's photo"),
    toggle('showBoardLogo', "Print the board's logo next to the school's"),
    { key: 'signatures', label: 'Signatures, in print order', kind: 'custom', editor: SignaturePicker, hint: 'Each signer at most once.' },
    toggle('classTeacherBlankLine', "Leave the class teacher's line blank for a pen signature", 'Needs the class teacher in the signatures.'),
    toggle('printDigitalSignatures', "Print each signer's stored signature"),
    heading('marksHeading', 'Marks grid heading', 'For example Scholastic areas.'),
    heading('coScholasticHeading', 'Co-scholastic heading', 'For example Co-scholastic areas.'),
    heading('nonScholasticHeading', 'Non-scholastic heading', 'For example Discipline and conduct.'),
    { key: 'footerNote', label: 'Footer note', kind: 'textarea', maxLength: 500, hint: 'Plain text, printed at the bottom.' },
    { key: 'description', label: 'Description', kind: 'textarea', maxLength: 500 },
    { key: 'status', label: 'Status', kind: 'select', required: true, defaultValue: 'active', options: STATUS },
  ],
  toForm: (r): FormValues => ({
    code: r.code,
    title: r.title,
    classId: r.classId ?? '',
    termIds: joinList(r.termIds),
    showAttendance: r.showAttendance,
    showGradeLegend: r.showGradeLegend,
    showStudentPhoto: r.showStudentPhoto,
    showBoardLogo: r.showBoardLogo,
    signatures: joinList(r.signatures),
    classTeacherBlankLine: r.classTeacherBlankLine,
    printDigitalSignatures: r.printDigitalSignatures,
    marksHeading: r.marksHeading ?? '',
    coScholasticHeading: r.coScholasticHeading ?? '',
    nonScholasticHeading: r.nonScholasticHeading ?? '',
    footerNote: r.footerNote ?? '',
    description: r.description ?? '',
    status: r.status,
  }),
  toInput: (v) => ({
    code: text(v.code),
    title: text(v.title),
    classId: orNull(v.classId),
    termIds: splitList(v.termIds),
    showAttendance: v.showAttendance === true,
    showGradeLegend: v.showGradeLegend === true,
    showStudentPhoto: v.showStudentPhoto === true,
    showBoardLogo: v.showBoardLogo === true,
    signatures: splitList(v.signatures),
    classTeacherBlankLine: v.classTeacherBlankLine === true,
    printDigitalSignatures: v.printDigitalSignatures === true,
    marksHeading: orNull(v.marksHeading),
    coScholasticHeading: orNull(v.coScholasticHeading),
    nonScholasticHeading: orNull(v.nonScholasticHeading),
    footerNote: orNull(v.footerNote),
    description: orNull(v.description),
    status: text(v.status) || 'active',
  }),
  rowActions: [
    {
      key: 'copy',
      label: 'Copy',
      icon: Copy,
      permission: 'crt.report_card_templates.create',
      endpoint: (r) => `/report-card-templates/${r.id}/copy`,
      confirm: (r) => ({ title: `Copy ${r.title}`, body: 'The copy keeps every setting, including the class, terms and status. Give it a new code.' }),
      form: {
        fields: [
          { key: 'code', label: 'New code', kind: 'text', required: true, maxLength: 20 },
          { key: 'title', label: 'New title', kind: 'text', maxLength: 150, hint: 'Leave empty to keep the same title.' },
        ],
        toInput: (v) => ({ code: text(v.code), title: orNull(v.title) }),
      },
      success: (res) => `Copied as ${String(res.code ?? 'a new template')}.`,
    },
  ],
};
