import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { PAGE_SIZE, studentOption, todayIndia, type StudentChoice } from './transfers';

/**
 * STU-06 Student conduct records (backend api/openapi/modules/stu-conduct.yaml): merit and misconduct entries on a student.
 * These are children's personal data: every call asks for `no-store`, nothing is kept in the browser, and nothing here logs a record.
 * The shapes, the calls and the small rules the screens need.
 */

export { PAGE_SIZE, studentOption, todayIndia };
export type { StudentChoice };

export type ConductKind = 'merit' | 'misconduct';
export type ConductSeverity = 'minor' | 'moderate' | 'major';

export interface ConductRecord {
  id: string;
  studentId: string;
  registrationCode: string;
  studentName: string;
  kind: ConductKind;
  category: string | null;
  severity: ConductSeverity;
  happenedOn: string;
  description: string | null;
  actionTaken: string | null;
  familyInformed: boolean;
  createdAt: string;
  updatedAt: string;
}

export const CATEGORY_MAX = 100;
export const DESCRIPTION_MAX = 2000;
export const ACTION_MAX = 1000;

export const KINDS: { value: ConductKind; label: string }[] = [
  { value: 'merit', label: 'Merit' },
  { value: 'misconduct', label: 'Misconduct' },
];
export const SEVERITIES: { value: ConductSeverity; label: string }[] = [
  { value: 'minor', label: 'Minor' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'major', label: 'Major' },
];

export const kindLabel = (v: string): string => KINDS.find((k) => k.value === v)?.label ?? v;
export const severityLabel = (v: string): string => SEVERITIES.find((s) => s.value === v)?.label ?? v;

// ---- what each person may do

export type ConductAction = 'view' | 'edit' | 'delete';
export interface ConductPerms {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

/** The actions a row offers. The server checks every call again; this only hides buttons that would be refused. */
export function allowedActions(perms: Pick<ConductPerms, 'view' | 'edit' | 'delete'>): ConductAction[] {
  if (!perms.view) return [];
  const out: ConductAction[] = ['view'];
  if (perms.edit) out.push('edit');
  if (perms.delete) out.push('delete');
  return out;
}

// ---- the form

export interface ConductForm {
  studentId: string;
  kind: ConductKind | '';
  category: string;
  severity: ConductSeverity | '';
  happenedOn: string;
  description: string;
  actionTaken: string;
  familyInformed: boolean;
}

export function blankConductForm(now: Date = new Date()): ConductForm {
  return { studentId: '', kind: '', category: '', severity: '', happenedOn: todayIndia(now), description: '', actionTaken: '', familyInformed: false };
}

export function formFromRecord(r: ConductRecord): ConductForm {
  return { studentId: r.studentId, kind: r.kind, category: r.category ?? '', severity: r.severity, happenedOn: r.happenedOn, description: r.description ?? '', actionTaken: r.actionTaken ?? '', familyInformed: r.familyInformed };
}

/** Problems the person can fix before anything is sent, keyed by field. The server checks all of it again. */
export function validateConductForm(f: ConductForm, now: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!f.studentId) errors.studentId = 'Choose the student.';
  if (!f.kind) errors.kind = 'Choose merit or misconduct.';
  if (!f.severity) errors.severity = 'Choose how serious it was.';
  if (!f.happenedOn) errors.happenedOn = 'Enter the day it happened.';
  else if (f.happenedOn > todayIndia(now)) errors.happenedOn = 'The date cannot be in the future.';
  if (f.category.trim().length > CATEGORY_MAX) errors.category = `Keep the category within ${CATEGORY_MAX} characters.`;
  if (f.description.trim().length > DESCRIPTION_MAX) errors.description = `Keep the description within ${DESCRIPTION_MAX} characters.`;
  if (f.actionTaken.trim().length > ACTION_MAX) errors.actionTaken = `Keep the action taken within ${ACTION_MAX} characters.`;
  return errors;
}

const orNull = (v: string): string | null => (v.trim() ? v.trim() : null);

/** The body of a create or a replace (the server replaces every field). Blank optional text goes as null. */
export function buildBody(f: ConductForm): Record<string, unknown> {
  return { studentId: f.studentId, kind: f.kind, category: orNull(f.category), severity: f.severity, happenedOn: f.happenedOn, description: orNull(f.description), actionTaken: orNull(f.actionTaken), familyInformed: f.familyInformed };
}

export interface ListQuery {
  page?: number;
  pageSize?: number;
  sort?: string;
  search?: string;
  studentId?: string;
  kind?: string;
  severity?: string;
}

/** The query string of the list. Empty filters are not sent. */
export function buildListQuery(q: ListQuery): string {
  const p = new URLSearchParams({ page: String(q.page ?? 1), pageSize: String(q.pageSize ?? PAGE_SIZE) });
  if (q.sort) p.set('sort', q.sort);
  if (q.search?.trim()) p.set('q', q.search.trim());
  if (q.studentId) p.set('studentId', q.studentId);
  if (q.kind) p.set('kind', q.kind);
  if (q.severity) p.set('severity', q.severity);
  return p.toString();
}

// ---- errors

/** A failed call: the status, the problem code, a message in plain words, and one message per field the server named. */
export class ConductError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: Record<string, string>,
    message: string,
  ) {
    super(message);
  }
}

type ProblemBody = { code?: string; detail?: string; errors?: { field: string; message: string }[] };

/** Reads a failed answer into a ConductError. The first message for a field wins. */
export async function readFailure(res: Response): Promise<ConductError> {
  let p: ProblemBody = {};
  try {
    p = (await res.json()) as ProblemBody;
  } catch {
    /* not JSON */
  }
  const fields: Record<string, string> = {};
  for (const e of p.errors ?? []) fields[e.field] ??= e.message;
  const code = p.code ?? 'error';
  let message: string;
  if (res.status === 403) message = code === 'read_only_visit' ? 'Nothing can be changed during a read-only support visit.' : p.detail || 'You do not have permission to do this.';
  else if (res.status === 404) message = 'This record no longer exists. Refresh the list.';
  else message = p.detail || 'Something went wrong. Please try again.';
  return new ConductError(res.status, code, fields, message);
}

// ---- the calls

/** The calls the conduct screens make. The generated client has no conduct endpoints yet, so this wraps the signed-in session. */
export function createConductApi(session: Session) {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, {
        method,
        cache: 'no-store',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ConductError(0, 'network', {}, 'Cannot reach the server. Check your connection.');
    }
    if (!res.ok) throw await readFailure(res);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  };
  const id = encodeURIComponent;
  return {
    list: (q: ListQuery) => call<{ items: ConductRecord[]; page: { total: number } }>('GET', `/student-conduct-records?${buildListQuery(q)}`),
    create: (f: ConductForm) => call<ConductRecord>('POST', '/student-conduct-records', buildBody(f)),
    update: (recordId: string, f: ConductForm) => call<ConductRecord>('PUT', `/student-conduct-records/${id(recordId)}`, buildBody(f)),
    remove: (recordId: string) => call<void>('DELETE', `/student-conduct-records/${id(recordId)}`),
    /** Students matching the text. Needs permission to view students. */
    students: async (q: string): Promise<StudentChoice[]> => {
      const p = new URLSearchParams({ pageSize: '20' });
      if (q.trim()) p.set('q', q.trim());
      return (await call<{ items: StudentChoice[] }>('GET', `/students?${p.toString()}`)).items;
    },
  };
}

export type ConductApi = ReturnType<typeof createConductApi>;
