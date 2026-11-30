import { createElement } from 'react';
import { UserMinus } from 'lucide-react';
import type { ColumnDef, CrudDescriptor } from '../../crud/descriptor';
import { formatDate } from '../aca/structure';
import { ExportCandidates } from './ExportCandidates';
import { RegisterApplicants } from './RegisterApplicants';

/**
 * EXM-09 Entrance exam registrations: admission applicants (ADM-06 registrations) registered as candidates for an
 * entrance exam, each with a roll number the server gives per exam. Candidates are added in a batch ("Register
 * applicants") and only ever change by being withdrawn; a withdrawn candidate may be registered again through the same
 * batch and keeps the roll number (A-35 c). Access is by permission only: the default Teacher role holds these
 * permissions for the whole school (A-35 a). Attendance, marks and the result come with ATT-02 and EXM-04.
 */

export type CandidateStatus = 'registered' | 'withdrawn';

export interface EntranceCandidate {
  id: string;
  entranceExamId: string;
  /** EEX-000001 */
  entranceExamCode: string;
  entranceExamTitle: string;
  examDate: string;
  /** Per exam, from 1; never reused or reassigned, also after a withdrawal and a new registration. */
  rollNumber: number;
  studentRegistrationId: string;
  /** The admission registration's number, REG-000045. */
  applicationNumber: string;
  applicantName: string;
  classId: string;
  className: string;
  status: CandidateStatus;
  withdrawnAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const CANDIDATE_STATUSES: { value: CandidateStatus; label: string }[] = [
  { value: 'registered', label: 'Registered' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export const ENDPOINT = '/entrance-exam-registrations';
const statusLabel = (v: string) => CANDIDATE_STATUSES.find((s) => s.value === v)?.label ?? v;
/** A timestamp as the day it fell on, in the browser's calendar. */
const day = (ts: string | null) => (ts ? formatDate(ts.slice(0, 10)) : '—');

export const entranceRegistrationsDescriptor: CrudDescriptor<EntranceCandidate> = {
  singular: 'candidate',
  title: 'Entrance exam registrations',
  plural: 'candidates',
  endpoint: ENDPOINT,
  permissions: {
    view: 'exm.entrance_exam_registrations.view',
    create: 'exm.entrance_exam_registrations.create',
    edit: 'exm.entrance_exam_registrations.edit',
    delete: 'exm.entrance_exam_registrations.delete',
  },
  defaultSort: 'entranceExamCode,rollNumber',
  searchPlaceholder: 'Search by roll, exam code, REG number or name',
  label: (r) => `${r.applicationNumber} · ${r.applicantName}`,
  filters: [
    { key: 'entranceExamId', label: 'Entrance exam', kind: 'select', remote: { endpoint: '/entrance-exams', value: 'id', label: 'title' } },
    { key: 'status', label: 'Status', kind: 'select', options: CANDIDATE_STATUSES },
  ],
  columns: [
    { key: 'entranceExamCode', label: 'Exam code', sort: 'entranceExamCode' },
    { key: 'rollNumber', label: 'Roll', sort: 'rollNumber', render: (r) => String(r.rollNumber) },
    { key: 'applicationNumber', label: 'REG code', sort: 'applicationNumber' },
    { key: 'applicantName', label: 'Applicant', sort: 'applicant' },
    { key: 'className', label: 'Class' },
    { key: 'status', label: 'Status', sort: 'status', render: (r) => statusLabel(r.status) },
  ] as ColumnDef<EntranceCandidate>[],
  // Nothing is typed in: candidates come from the batch form and change only by a withdrawal.
  fields: [],
  fixedRows: true,
  toForm: () => ({}),
  toInput: () => ({}),
  detail: (r) => [
    { label: 'Entrance exam', value: `${r.entranceExamTitle} (${r.entranceExamCode})` },
    { label: 'Exam date', value: formatDate(r.examDate) },
    { label: 'Roll number', value: String(r.rollNumber) },
    { label: 'Application', value: r.applicationNumber },
    { label: 'Applicant', value: r.applicantName },
    { label: 'Class applied for', value: r.className },
    { label: 'Status', value: statusLabel(r.status) },
    { label: 'Registered on', value: day(r.createdAt) },
    ...(r.withdrawnAt ? [{ label: 'Withdrawn on', value: day(r.withdrawnAt) }] : []),
  ],
  rowActions: [
    {
      key: 'withdraw',
      label: 'Withdraw',
      permission: 'exm.entrance_exam_registrations.edit',
      icon: UserMinus,
      destructive: true,
      visible: (r) => r.status === 'registered',
      endpoint: (r) => `${ENDPOINT}/${encodeURIComponent(r.id)}/withdraw`,
      confirm: (r) => ({
        title: 'Withdraw this candidate?',
        body: `${r.applicantName} (roll ${r.rollNumber}) will be withdrawn from ${r.entranceExamTitle}. They can be registered for this exam again later and will keep roll ${r.rollNumber}, which is not given to anyone else.`,
      }),
      success: (res) => `${String(res.applicantName ?? 'The candidate')} was withdrawn.`,
    },
  ],
  customCreate: {
    label: 'Register applicants',
    render: (ctx) => createElement(RegisterApplicants, ctx),
  },
  // A-35 (d): the candidates the list shows, as a CSV file.
  toolbar: (list) => createElement(ExportCandidates, { list }),
};
