import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { formatDate, todayIso } from './calendar';
import { MyChildError } from './myChild';

/**
 * SLF-08 leave requests (backend slf-leave.yaml): a parent asks the school to excuse a child for some days; a student
 * account may ask for itself. Admin or Principal decides in the approvals inbox (founder A-38); approved leave never
 * changes attendance marks, the calendar only shows it. Dates are India calendar dates, 'YYYY-MM-DD'.
 * TODO(SLF-08): switch to the generated operation types once slf-leave.yaml is merged into the contract.
 */

/** How far back the first day away may be, in calendar days before today in India (founder A-38). */
export const MAX_DAYS_BACK = 7;
export const MAX_REASON = 500;

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
/** What a calendar day shows: leave asked for and waiting, or approved. */
export type LeaveMark = 'pending' | 'approved';

export interface LeaveRequest {
  id: string;
  /** The absence report's number (ABS-000123), the one the school sees. */
  code: string;
  studentId: string;
  studentName: string;
  firstDayAway: string;
  lastDayAway: string;
  reason: string;
  status: LeaveStatus;
  decisionNote: string | null;
  requestedAt: string;
  decidedAt: string | null;
}

export interface LeaveInput {
  studentId: string;
  firstDayAway: string;
  lastDayAway: string;
  reason: string;
}

export type LeaveField = 'firstDayAway' | 'lastDayAway' | 'reason';
export type LeaveProblems = Partial<Record<LeaveField, string>>;

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Waiting for the school', tone: 'info' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Not approved', tone: 'warning' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

/** Only a request still waiting for a decision can be withdrawn (the server answers 409 not_pending otherwise). */
export function canWithdraw(r: Pick<LeaveRequest, 'status'>): boolean {
  return r.status === 'pending';
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar date moved by whole days; computed in UTC so no time zone can shift it. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The earliest first day away that may be asked for today. */
export function earliestFirstDay(today: string): string {
  return addDays(today, -MAX_DAYS_BACK);
}

export const TOO_FAR_BACK = (today: string) => `That is more than ${MAX_DAYS_BACK} days ago. Ask for days from ${formatDate(earliestFirstDay(today))} on.`;
export const BEFORE_FIRST_DAY = 'The last day away cannot be before the first day.';

/** The form's own checks, the same rules the server applies; the server's answer still wins. */
export function leaveProblems(input: Omit<LeaveInput, 'studentId'>, today: string): LeaveProblems {
  const p: LeaveProblems = {};
  const first = input.firstDayAway.trim();
  const last = input.lastDayAway.trim();
  if (!ISO.test(first)) p.firstDayAway = 'Enter the first day away.';
  else if (first < earliestFirstDay(today)) p.firstDayAway = TOO_FAR_BACK(today);
  if (!ISO.test(last)) p.lastDayAway = 'Enter the last day away.';
  else if (ISO.test(first) && last < first) p.lastDayAway = BEFORE_FIRST_DAY;
  const reason = input.reason.trim();
  if (!reason) p.reason = 'Tell the school why.';
  else if (reason.length > MAX_REASON) p.reason = `Keep it under ${MAX_REASON} characters.`;
  return p;
}

type FieldError = { field: string; code?: string; message: string };
type ProblemBody = { code?: string; detail?: string; errors?: FieldError[] } | null;

/** The server's field errors (400 validation_failed) as messages on the form's fields, in the parent's words. */
export function fieldProblems(errors: readonly FieldError[] | undefined, today: string): LeaveProblems {
  const p: LeaveProblems = {};
  for (const e of errors ?? []) {
    if (e.field !== 'firstDayAway' && e.field !== 'lastDayAway' && e.field !== 'reason') continue;
    const message = e.code === 'too_far_back' ? TOO_FAR_BACK(today) : e.code === 'before_first_day' ? BEFORE_FIRST_DAY : e.message;
    p[e.field] ??= message;
  }
  return p;
}

/** A failed leave call: `code` is the server's (overlaps, not_pending, validation_failed), `fields` its field errors. */
export class LeaveError extends MyChildError {
  constructor(
    message: string,
    status: number,
    readonly code: string | null = null,
    readonly fields: LeaveProblems = {},
  ) {
    super(message, status);
  }
}

function messageFor(status: number, body: ProblemBody): string {
  if (status === 0) return 'Cannot reach the school. Check your connection, then try again.';
  if (status === 403) return 'Your school has not turned leave requests on.';
  if (status === 404) return 'This child is not linked to your account.';
  if (body?.code === 'overlaps') return body.detail ?? 'These days overlap leave already asked for.';
  if (body?.code === 'not_pending') return 'The school has already decided this request, so it cannot be withdrawn.';
  if (body?.code === 'validation_failed') return 'Check the highlighted fields.';
  return body?.detail ?? 'Something went wrong. Please try again.';
}

/**
 * The days of `month` ('YYYY-MM') covered by leave that is waiting or approved, for one child. Approved wins when two
 * requests cover the same day. Rejected and withdrawn requests mark nothing.
 */
export function leaveDays(requests: readonly LeaveRequest[], studentId: string, month: string): Map<string, LeaveMark> {
  const out = new Map<string, LeaveMark>();
  const start = `${month}-01`;
  const end = lastOfMonth(month);
  for (const r of requests) {
    if (r.studentId !== studentId || (r.status !== 'pending' && r.status !== 'approved')) continue;
    if (!ISO.test(r.firstDayAway) || !ISO.test(r.lastDayAway)) continue;
    let day = r.firstDayAway > start ? r.firstDayAway : start;
    const until = r.lastDayAway < end ? r.lastDayAway : end;
    for (; day <= until; day = addDays(day, 1)) if (out.get(day) !== 'approved') out.set(day, r.status);
  }
  return out;
}

function lastOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** The calendar's own marks (days with a mark) and the requests' days (also future ones) as one map; approved wins. */
export function mergeLeave(marked: readonly { date: string; leave?: LeaveMark | null }[], fromRequests: ReadonlyMap<string, LeaveMark>): Map<string, LeaveMark> {
  const out = new Map(fromRequests);
  for (const d of marked) if (d.leave && out.get(d.date) !== 'approved') out.set(d.date, d.leave);
  return out;
}

export function createLeaveApi(session: Pick<Session, 'fetch'>) {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new LeaveError(messageFor(0, null), 0);
    }
    if (!res.ok) {
      const b = (await res.json().catch(() => null)) as ProblemBody;
      throw new LeaveError(messageFor(res.status, b), res.status, b?.code ?? null, fieldProblems(b?.errors, todayIso()));
    }
    return (await res.json()) as T;
  };
  return {
    list: (studentId: string) => call<{ items: LeaveRequest[] }>('GET', `/me/leave-requests?${new URLSearchParams({ studentId }).toString()}`).then((r) => r.items),
    create: (input: LeaveInput) => call<LeaveRequest>('POST', '/me/leave-requests', input),
    withdraw: (id: string) => call<LeaveRequest>('POST', `/me/leave-requests/${encodeURIComponent(id)}/withdraw`),
  };
}

export type LeaveApi = ReturnType<typeof createLeaveApi>;
