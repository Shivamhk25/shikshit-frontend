import { createElement } from 'react';
import { Ban, Eye, Printer } from 'lucide-react';
import type { Session } from '@shikshit/shared/session';
import type { CrudDescriptor, FormValues } from '../../crud/descriptor';
import { Pill } from '../../design-system';
import { API_BASE } from '../../shell/web-session';
import { formatDate, formatDateTime } from '../adm/dates';

/**
 * CRT-01 Certificates (backend api/openapi/modules/crt-certificates.yaml, screen `certificates`). An issued
 * certificate is a snapshot: it is never edited or deleted, only printed (each print recorded) and revoked with a
 * reason. The rows carry no certificate text; the detail does.
 */

export type CertificateStatus = 'issued' | 'revoked';

export interface Certificate {
  id: string;
  number: string;
  template: { id: string; code: string; title: string };
  student: { id: string; name: string; code: string };
  issuedOn: string;
  remarks: string | null;
  status: CertificateStatus;
  revokedAt: string | null;
  revokeReason: string | null;
  printCount: number;
  copiesPrinted: number;
  lastPrintedAt: string | null;
  createdAt: string;
}

export interface CertificateDetail extends Certificate {
  salutation: string | null;
  body: string;
  signedBy: string | null;
}

export const MAX_COPIES = 50;
export const MAX_REASON = 500;

const text = (v: string | number | boolean | undefined) => String(v ?? '').trim();

/** Revoked certificates can no longer be printed or downloaded (the server answers 409 `revoked`). */
export const canPrint = (c: Pick<Certificate, 'status'>) => c.status === 'issued';

/** The server's refusals, in plain words. A refusal about a field still shows on that field. */
export const CERTIFICATE_ERRORS: Record<string, string> = {
  revoked: 'This certificate was revoked, so it can no longer be printed or downloaded.',
  already_revoked: 'This certificate was already revoked.',
};

/** Copies as the form's text, or the reason it cannot be sent. */
export function parseCopies(raw: string | number | boolean | undefined): { copies: number } | { error: string } {
  const v = text(raw);
  if (!/^\d+$/.test(v)) return { error: `Enter a whole number from 1 to ${MAX_COPIES}.` };
  const n = Number(v);
  if (n < 1 || n > MAX_COPIES) return { error: `Enter a whole number from 1 to ${MAX_COPIES}.` };
  return { copies: n };
}

const copiesWord = (n: number) => `${n} ${n === 1 ? 'copy' : 'copies'}`;

/** Fields of the print and revoke confirmations, shared by the list and the detail screen. */
export const PRINT_FIELDS = [{ key: 'copies', label: 'Copies', kind: 'number' as const, required: true, min: 1, max: MAX_COPIES, defaultValue: 1, hint: `From 1 to ${MAX_COPIES}. Each print is recorded with your name.` }];
export const REVOKE_FIELDS = [{ key: 'reason', label: 'Reason', kind: 'textarea' as const, required: true, maxLength: MAX_REASON, hint: 'Kept on file with the certificate number. The certificate cannot be printed or downloaded afterwards.' }];
export const printBody = (v: FormValues) => {
  const r = parseCopies(v.copies);
  return { copies: 'copies' in r ? r.copies : Number(v.copies) };
};
export const revokeBody = (v: FormValues) => ({ reason: text(v.reason) });

export const certificatesDescriptor: CrudDescriptor<Certificate> = {
  singular: 'certificate',
  title: 'Certificates',
  endpoint: '/certificates',
  permissions: { view: 'crt.certificates.view', create: 'crt.certificates.create', edit: 'crt.certificates.edit', delete: 'crt.certificates.delete' },
  defaultSort: '-number',
  searchPlaceholder: 'Search number, student or code',
  addWords: { label: 'Issue certificate', done: 'Certificate issued.' },
  fixedRows: true,
  errorMessages: CERTIFICATE_ERRORS,
  label: (r) => r.number,
  filters: [
    { key: 'status', label: 'Statuses', kind: 'select', options: [{ value: 'issued', label: 'Issued' }, { value: 'revoked', label: 'Revoked' }] },
    { key: 'templateId', label: 'Certificates', kind: 'select', remote: { endpoint: '/certificate-templates', value: 'id', label: 'title' } },
  ],
  columns: [
    { key: 'number', label: 'Certificate no.', sort: 'number', cell: (r) => (r.status === 'revoked' ? createElement('span', { className: 'inline-flex items-center gap-2' }, r.number, createElement(Pill, { tone: 'danger', children: 'Revoked' })) : r.number), render: (r) => r.number },
    { key: 'certificate', label: 'Certificate', sort: 'certificate', render: (r) => r.template.title },
    { key: 'code', label: 'Student code', sort: 'code', render: (r) => r.student.code },
    { key: 'student', label: 'Student', sort: 'student', render: (r) => r.student.name },
    { key: 'issued', label: 'Issued', sort: 'issued', render: (r) => formatDate(r.issuedOn) },
    { key: 'printed', label: 'Printed', sort: 'printed', render: (r) => (r.lastPrintedAt ? formatDateTime(r.lastPrintedAt) : 'Not printed') },
    { key: 'printCount', label: 'Print', render: (r) => String(r.printCount) },
    { key: 'copiesPrinted', label: 'Copies', render: (r) => String(r.copiesPrinted) },
  ],
  fields: [
    { key: 'studentId', label: 'Student', kind: 'select', required: true, hint: 'Type part of the name or code. The certificate uses the details on file today.', remote: { endpoint: '/students', value: 'id', label: 'fullName', detail: 'registrationCode', search: true } },
    { key: 'templateId', label: 'Certificate', kind: 'select', required: true, remote: { endpoint: '/certificate-templates', value: 'id', label: 'title', detail: 'code', filters: { status: 'active' } } },
    { key: 'issuedOn', label: 'Date of issue', kind: 'date', hint: 'Leave empty for today. It cannot be in the future.' },
    { key: 'remarks', label: 'Internal note', kind: 'textarea', maxLength: 500, hint: 'For the school only. It is never printed.' },
  ],
  toForm: () => ({}),
  toInput: (v) => ({
    studentId: text(v.studentId),
    templateId: text(v.templateId),
    ...(text(v.issuedOn) ? { issuedOn: text(v.issuedOn) } : {}),
    ...(text(v.remarks) ? { remarks: text(v.remarks) } : {}),
  }),
  rowLinks: [{ key: 'view', label: 'View', permission: 'crt.certificates.view', href: (r) => `/certificates/${r.id}`, icon: Eye }],
  rowActions: [
    {
      key: 'print',
      label: 'Record print',
      permission: 'crt.certificates.edit',
      icon: Printer,
      visible: canPrint,
      endpoint: (r) => `/certificates/${r.id}/prints`,
      confirm: (r) => ({ title: `Record a print of ${r.number}?`, body: `${r.student.name}, ${r.template.title}. This adds one print to the certificate.` }),
      form: { fields: PRINT_FIELDS, toInput: printBody },
      success: (res) => `Print recorded: ${copiesWord(Number(res.copiesPrinted ?? 0))} in all.`,
    },
    {
      key: 'revoke',
      label: 'Revoke',
      permission: 'crt.certificates.delete',
      icon: Ban,
      destructive: true,
      visible: canPrint,
      endpoint: (r) => `/certificates/${r.id}/revoke`,
      confirm: (r) => ({ title: `Revoke ${r.number}?`, body: `${r.student.name}, ${r.template.title}. It stays on file with its number and your reason, but cannot be printed or downloaded again. This cannot be undone.` }),
      form: { fields: REVOKE_FIELDS, toInput: revokeBody },
      success: () => 'Certificate revoked.',
    },
  ],
};

export class CertificateError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

async function failure(res: Response): Promise<CertificateError> {
  let body: { code?: string; detail?: string } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    /* not JSON */
  }
  const code = body.code ?? '';
  if (res.status === 403) return new CertificateError(403, code, 'You do not have permission to do this.');
  if (res.status === 404) return new CertificateError(404, code, 'This certificate was not found.');
  if (res.status === 422 && code === 'pdf_unsupported_text') {
    return new CertificateError(422, code, `The PDF cannot draw some of the text yet${body.detail ? `: ${body.detail}` : '.'} The certificate text below can still be read.`);
  }
  if (CERTIFICATE_ERRORS[code]) return new CertificateError(res.status, code, CERTIFICATE_ERRORS[code]);
  return new CertificateError(res.status, code, body.detail || 'Something went wrong. Please try again.');
}

export function createCertificatesApi(session: Session) {
  const call = async (path: string, init?: RequestInit): Promise<Response> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, init);
    } catch {
      throw new CertificateError(0, '', 'Cannot reach the server. Check your connection.');
    }
    if (!res.ok) throw await failure(res);
    return res;
  };
  const post = async <T>(path: string, body: unknown) => (await call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json() as Promise<T>;
  const id = encodeURIComponent;
  return {
    get: async (certificateId: string) => (await call(`/certificates/${id(certificateId)}`)).json() as Promise<CertificateDetail>,
    pdf: async (certificateId: string) => (await call(`/certificates/${id(certificateId)}/certificate.pdf`)).blob(),
    recordPrint: (certificateId: string, copies: number) => post<Certificate>(`/certificates/${id(certificateId)}/prints`, { copies }),
    revoke: (certificateId: string, reason: string) => post<Certificate>(`/certificates/${id(certificateId)}/revoke`, { reason }),
  };
}
export type CertificatesApi = ReturnType<typeof createCertificatesApi>;
