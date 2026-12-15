import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * EXM-04 Entrance exam results (backend api/openapi/modules/exm-entranceresults.yaml, screen `entrance_exam_results`,
 * Web-only). The marks or absence of each registered candidate, saved in bulk (at most 200 per call, all or none per
 * call), published once (which freezes the maximum and passing marks), and changed after that only by a correction
 * with a reason. Types and calls are written by hand from the contract.
 */

export type Outcome = 'pending' | 'absent' | 'qualified' | 'not_qualified';

export interface EntranceResult {
  registrationId: string;
  entranceExamId: string;
  rollNumber: number;
  applicationNumber: string;
  applicantName: string;
  className: string;
  /** Null while no result is entered. */
  absent: boolean | null;
  marks: number | null;
  rank: number | null;
  outcome: Outcome;
  qualified: boolean;
  correctionCount: number;
  lastCorrectedAt: string | null;
}

export interface ResultSheet {
  entranceExamId: string;
  code: string;
  title: string;
  maxMarks: number;
  passingMarks: number;
  published: boolean;
  publishedAt: string | null;
  candidates: number;
  pending: number;
  absent: number;
  qualified: number;
  notQualified: number;
}

export interface ResultPage {
  items: EntranceResult[];
  page: { number: number; size: number; total: number };
}

export interface ExamOption {
  id: string;
  code: string;
  title: string;
}

export const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'pending', label: 'No result yet' },
  { value: 'absent', label: 'Absent' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'not_qualified', label: 'Not qualified' },
];
export const outcomeLabel = (o: Outcome) => OUTCOMES.find((x) => x.value === o)?.label ?? o;
export const OUTCOME_TONE: Record<Outcome, 'neutral' | 'warning' | 'success' | 'danger'> = { pending: 'neutral', absent: 'warning', qualified: 'success', not_qualified: 'danger' };

export const SORTS: { value: string; label: string }[] = [
  { value: 'rollNumber', label: 'Roll number' },
  { value: 'applicant', label: 'Applicant name' },
  { value: 'rank', label: 'Rank, best first' },
  { value: '-marks', label: 'Marks, highest first' },
];

/** The most results one save call takes (the contract's maxItems). */
export const MAX_SAVE = 200;
export const PAGE_SIZE = 50;
export const MIN_REASON = 5;
export const MAX_REASON = 500;

/** What the person typed for one candidate and has not saved. */
export interface Draft {
  absent: boolean;
  /** The marks as typed. Empty when absent. */
  marks: string;
}
export type Drafts = Record<string, Draft>;

/** What a row shows: the unsaved draft if there is one, else what the server holds. */
export function shownDraft(row: EntranceResult, drafts: Drafts): Draft {
  return drafts[row.registrationId] ?? { absent: row.absent === true, marks: row.marks === null ? '' : String(row.marks) };
}

/** A draft that equals the saved value is not a change. */
export function isChanged(row: EntranceResult, d: Draft): boolean {
  if (d.absent) return row.absent !== true;
  if (row.absent !== false) return true;
  const n = Number(d.marks);
  return d.marks.trim() === '' || Number.isNaN(n) || n !== row.marks;
}

/** Marks as typed: 0 up to the exam's maximum, at most two decimals. Returns the number or the reason it is refused. */
export function parseMarks(raw: string, max: number): { marks: number } | { error: string } {
  const v = raw.trim();
  if (v === '') return { error: 'Enter the marks, or mark the candidate absent.' };
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return { error: 'Enter marks as a number with at most two decimals.' };
  const n = Number(v);
  if (n > max) return { error: `Marks cannot be more than ${max}.` };
  return { marks: n };
}

export interface SaveEntry {
  registrationId: string;
  absent: boolean;
  marks?: number;
}

/** The entries to save, and a message per candidate whose typed marks cannot be sent (nothing is sent until all are valid). */
export function buildSave(drafts: Drafts, max: number): { entries: SaveEntry[]; errors: Record<string, string> } {
  const entries: SaveEntry[] = [];
  const errors: Record<string, string> = {};
  for (const [registrationId, d] of Object.entries(drafts)) {
    if (d.absent) {
      entries.push({ registrationId, absent: true });
      continue;
    }
    const m = parseMarks(d.marks, max);
    if ('error' in m) errors[registrationId] = m.error;
    else entries.push({ registrationId, absent: false, marks: m.marks });
  }
  return { entries, errors };
}

export function chunk<T>(items: T[], size = MAX_SAVE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** The reason of a correction, trimmed, or why it is refused (5 to 500 characters, counted after trimming). */
export function checkReason(raw: string): string {
  const n = raw.trim().length;
  if (n < MIN_REASON) return `Give the reason in at least ${MIN_REASON} characters.`;
  if (n > MAX_REASON) return `Keep the reason to ${MAX_REASON} characters or fewer.`;
  return '';
}

export interface CorrectionInput {
  absent: boolean;
  marks?: number;
  reason: string;
}

export function buildCorrection(d: Draft, reason: string, max: number): { body: CorrectionInput } | { errors: { marks?: string; reason?: string } } {
  const errors: { marks?: string; reason?: string } = {};
  let marks: number | undefined;
  if (!d.absent) {
    const m = parseMarks(d.marks, max);
    if ('error' in m) errors.marks = m.error;
    else marks = m.marks;
  }
  const r = checkReason(reason);
  if (r) errors.reason = r;
  if (errors.marks || errors.reason) return { errors };
  return { body: d.absent ? { absent: true, reason: reason.trim() } : { absent: false, marks, reason: reason.trim() } };
}

/** How many times and when a result was corrected after publishing; the API gives the count and the last time only. */
export function correctionNote(r: Pick<EntranceResult, 'correctionCount' | 'lastCorrectedAt'>, date: (iso: string | null) => string): string {
  if (r.correctionCount === 0) return '';
  const times = r.correctionCount === 1 ? 'Corrected once' : `Corrected ${r.correctionCount} times`;
  return r.lastCorrectedAt ? `${times}, last on ${date(r.lastCorrectedAt)}` : times;
}

export interface FieldProblem {
  field: string;
  code: string;
  message: string;
}

export class ResultsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: FieldProblem[] = [],
  ) {
    super(message);
  }
}

/** The server's refusals, in plain words. */
export const RESULT_ERRORS: Record<string, string> = {
  published: 'The results are already published. Change a result with a correction instead.',
  not_published: 'The results are not published yet. Save the result instead of correcting it.',
  already_published: 'These results were already published.',
  no_candidates: 'Nobody is registered for this exam yet, so there is nothing to publish.',
  results_incomplete: 'Some registered candidates have no result yet. Enter their marks or mark them absent, then publish again.',
  unchanged: 'Nothing was changed. Change the marks or the absence before saving a correction.',
};

/** Per-candidate messages for `items[i].marks` and `items[i].registrationId` problems, by the candidate's id. */
export function itemProblems(fields: FieldProblem[], sent: SaveEntry[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const m = /^items\[(\d+)\]\.(marks|registrationId)$/.exec(f.field);
    if (!m) continue;
    const entry = sent[Number(m[1])];
    if (!entry) continue;
    const text = f.code === 'not_a_candidate' ? 'Not a registered candidate of this exam (withdrawn?). Reload the sheet.' : f.code === 'duplicate' ? 'Listed twice in one save.' : f.message;
    out[entry.registrationId] = text;
  }
  return out;
}

async function failure(res: Response): Promise<ResultsError> {
  let body: { code?: string; detail?: string; errors?: FieldProblem[] } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    /* not JSON */
  }
  const code = body.code ?? '';
  if (res.status === 403) return new ResultsError(403, code, 'You do not have permission to do this.');
  if (res.status === 404) return new ResultsError(404, code, 'This entrance exam or candidate was not found.');
  const known = RESULT_ERRORS[code];
  if (known) return new ResultsError(res.status, code, known);
  return new ResultsError(res.status, code, body.detail || 'Something went wrong. Please try again.', Array.isArray(body.errors) ? body.errors : []);
}

export function createResultsApi(session: Session) {
  const call = async (path: string, init?: RequestInit): Promise<Response> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, init);
    } catch {
      throw new ResultsError(0, '', 'Cannot reach the server. Check your connection.');
    }
    if (!res.ok) throw await failure(res);
    return res;
  };
  const send = async <T>(method: string, path: string, body?: unknown) =>
    (await call(path, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })).json() as Promise<T>;
  const id = encodeURIComponent;
  return {
    exams: async () => (await send<{ items: ExamOption[] }>('GET', '/entrance-exams?page=1&pageSize=200&sort=-examDate')).items,
    sheet: (examId: string) => send<ResultSheet>('GET', `/entrance-exam-result-sheets/${id(examId)}`),
    list: (q: { examId: string; page: number; sort: string; outcome: string; search: string }) => {
      const p = new URLSearchParams({ entranceExamId: q.examId, page: String(q.page), pageSize: String(PAGE_SIZE), sort: q.sort });
      if (q.outcome) p.set('outcome', q.outcome);
      if (q.search.trim()) p.set('q', q.search.trim());
      return send<ResultPage>('GET', `/entrance-exam-results?${p.toString()}`);
    },
    save: (examId: string, items: SaveEntry[]) => send<ResultSheet>('PUT', '/entrance-exam-results', { entranceExamId: examId, items }),
    publish: (examId: string) => send<ResultSheet>('POST', `/entrance-exam-result-sheets/${id(examId)}/publish`),
    correct: (registrationId: string, body: CorrectionInput) => send<EntranceResult>('POST', `/entrance-exam-results/${id(registrationId)}/correct`, body),
  };
}
export type ResultsApi = ReturnType<typeof createResultsApi>;
