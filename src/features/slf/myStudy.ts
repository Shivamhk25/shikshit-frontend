import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { formatDate, parseDay } from './calendar';
import { MyChildError } from './myChild';

/**
 * SLF-04 (diary half) and SLF-05: the class diary and the homework of the selected child (or a student's own).
 * TODO(SLF-04, SLF-05): switch to the generated client once slf-diary.yaml and slf-homework.yaml are merged.
 */

// ---- Diary (GET /me/diary, getMyDiary) ----

export interface MyDiaryEntry {
  id: string;
  subjectName: string | null;
  /** 1 to 12; null means the whole day. */
  period: number | null;
  taught: string | null;
  homework: string;
  homeworkDue: string | null;
  familyNote: string | null;
  teacherName: string | null;
}

export interface MyDiaryDay {
  date: string;
  entries: MyDiaryEntry[];
}

export interface MyDiaryWeek {
  /** The Monday the week starts on. */
  weekOf: string;
  /** Monday to Sunday, always seven. */
  days: MyDiaryDay[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The day `days` after `day` ('YYYY-MM-DD', read as a local calendar date so no time zone can shift it). */
export function addDays(day: string, days: number): string {
  const p = parseDay(day);
  if (!p) return day;
  return iso(new Date(p.year, p.month - 1, p.day + days));
}

/** The Monday of the week (Monday to Sunday) that contains `day`. */
export function weekStart(day: string): string {
  const p = parseDay(day);
  if (!p) return day;
  const back = (new Date(p.year, p.month - 1, p.day).getDay() + 6) % 7;
  return addDays(day, -back);
}

/** The seven days, Monday to Sunday, of the week starting `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** '23 to 29 November 2026', '30 November to 6 December 2026', '29 December 2025 to 4 January 2026'. */
export function formatWeek(monday: string): string {
  const sunday = addDays(monday, 6);
  if (monday.slice(0, 4) !== sunday.slice(0, 4)) return `${formatDate(monday)} to ${formatDate(sunday)}`;
  if (monday.slice(0, 7) === sunday.slice(0, 7)) return `${Number(monday.slice(8))} to ${formatDate(sunday)}`;
  return `${formatDate(monday, false)} to ${formatDate(sunday)}`;
}

/** 'Monday', for a calendar date. */
export function weekdayName(day: string): string {
  const p = parseDay(day);
  return p ? new Date(p.year, p.month - 1, p.day).toLocaleDateString('en-IN', { weekday: 'long' }) : day;
}

export function periodLabel(period: number | null): string {
  return period === null ? 'All day' : `Period ${period}`;
}

/** The seven days of the answer in order, filling any day the server left out so the week always shows whole. */
export function diaryDays(week: MyDiaryWeek): MyDiaryDay[] {
  const byDate = new Map(week.days.map((d) => [d.date, d]));
  return weekDays(weekStart(week.weekOf)).map((date) => byDate.get(date) ?? { date, entries: [] });
}

export function entryCount(week: MyDiaryWeek): number {
  return week.days.reduce((n, d) => n + d.entries.length, 0);
}

// ---- Homework (GET /me/assignments, GET /me/assignments/{id}, PUT /me/assignments/{id}/submission) ----

export type HomeworkFilter = 'due' | 'submitted' | 'all';

export const HOMEWORK_FILTERS: { value: HomeworkFilter; label: string }[] = [
  { value: 'due', label: 'Due' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'all', label: 'All' },
];

export type SubmissionStatus = 'submitted' | 'reviewed' | 'returned';

export interface MySubmission {
  status: SubmissionStatus;
  submittedAt: string;
  late: boolean;
  score: number | null;
  maxScore: number | null;
  feedback: string | null;
  /** The text handed in from home; null when the school recorded the work. */
  text: string | null;
}

export interface MyAssignmentSummary {
  id: string;
  title: string;
  subjectName: string;
  dueOn: string;
  allowLate: boolean;
  allowChanges: boolean;
  submission: MySubmission | null;
}

export interface MyAssignment extends MyAssignmentSummary {
  instructions: string | null;
}

export const MAX_SUBMISSION = 4000;

/** Work handed in today counts as late once today (India) is after the due date. */
export function isLate(dueOn: string, today: string): boolean {
  return today > dueOn;
}

/** The teacher has scored the work: a score is recorded or the work is marked reviewed. */
export function isScored(s: MySubmission | null): boolean {
  return s !== null && (s.score !== null || s.status === 'reviewed');
}

export type SubmitBlock = 'already_scored' | 'changes_not_allowed' | 'closed';

export type CanSubmit = { ok: true; replace: boolean; late: boolean } | { ok: false; reason: SubmitBlock };

/**
 * Whether work may be handed in today, in the server's order: scored work stays as it is; work already handed in is
 * replaced only when the assignment allows changes or the teacher returned it; after the due date only when late work
 * is allowed, and then it is late. A closed assignment is only known from the server's 409 `closed`.
 */
export function canSubmit(a: MyAssignmentSummary, today: string): CanSubmit {
  const s = a.submission;
  if (s) {
    if (isScored(s)) return { ok: false, reason: 'already_scored' };
    if (!a.allowChanges && s.status !== 'returned') return { ok: false, reason: 'changes_not_allowed' };
  }
  const late = isLate(a.dueOn, today);
  if (late && !a.allowLate) return { ok: false, reason: 'closed' };
  return { ok: true, replace: s !== null, late };
}

export const BLOCK_MESSAGES: Record<SubmitBlock, string> = {
  already_scored: 'The teacher has already scored this work, so it can no longer be changed.',
  changes_not_allowed: 'This homework cannot be changed once it is submitted.',
  closed: 'This homework no longer takes work. Ask the teacher if more time is needed.',
};

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface Badge {
  label: string;
  tone: Tone;
}

/** 8, 8.5, 7.25: a score without trailing zeros. */
function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function scoreLabel(s: MySubmission): string | null {
  if (s.score === null) return null;
  return s.maxScore === null ? `Score ${num(s.score)}` : `Score ${num(s.score)} / ${num(s.maxScore)}`;
}

/** The pills on a homework row: where it stands, then late and the score when they apply. */
export function homeworkBadges(a: MyAssignmentSummary, today: string): Badge[] {
  const s = a.submission;
  if (!s) {
    if (!isLate(a.dueOn, today)) return [{ label: 'To do', tone: 'info' }];
    return a.allowLate ? [{ label: 'Overdue', tone: 'danger' }] : [{ label: 'Not submitted', tone: 'neutral' }];
  }
  const out: Badge[] = [
    s.status === 'returned' ? { label: 'Returned to redo', tone: 'warning' } : s.status === 'reviewed' || s.score !== null ? { label: 'Reviewed', tone: 'success' } : { label: 'Submitted', tone: 'success' },
  ];
  if (s.late) out.push({ label: 'Late', tone: 'warning' });
  const score = scoreLabel(s);
  if (score) out.push({ label: score, tone: 'neutral' });
  return out;
}

export function dueLabel(dueOn: string, today: string): string {
  if (dueOn === today) return 'Due today';
  if (dueOn === addDays(today, 1)) return 'Due tomorrow';
  return isLate(dueOn, today) ? `Was due on ${formatDate(dueOn)}` : `Due on ${formatDate(dueOn)}`;
}

// ---- API ----

type ProblemBody = { code?: string; detail?: string; errors?: { field: string; message: string }[] } | null;

/** A failed study request; `code` is the server's problem code (already_scored, closed, changes_not_allowed). */
export class MyStudyError extends MyChildError {
  constructor(
    message: string,
    status: number,
    readonly code: string | null = null,
  ) {
    super(message, status);
  }
}

/** What to tell the family after a failed submit. */
export function submitMessage(status: number, body: ProblemBody): string {
  const code = body?.code;
  if (code === 'already_scored' || code === 'changes_not_allowed' || code === 'closed') return BLOCK_MESSAGES[code];
  if (status === 403) return 'Your school has not turned on submitting homework here. Hand the work in at school.';
  if (status === 404) return 'This homework is no longer available.';
  if (status === 400) return body?.errors?.[0]?.message ?? 'Write the work before submitting.';
  return 'The work could not be submitted. Please try again.';
}

export function createMyStudyApi(session: Pick<Session, 'fetch'>) {
  const send = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new MyStudyError('Cannot reach the school. Check your connection, then try again.', 0);
    }
    if (!res.ok) {
      const b = (await res.json().catch(() => null)) as ProblemBody;
      const message = method === 'GET' ? (res.status === 404 ? 'Not found.' : res.status === 403 ? 'Turned off by the school.' : 'This could not be loaded.') : submitMessage(res.status, b);
      throw new MyStudyError(message, res.status, b?.code ?? null);
    }
    return (await res.json()) as T;
  };
  const q = (p: Record<string, string>) => new URLSearchParams(p).toString();
  return {
    diary: (studentId: string, weekOf: string) => send<MyDiaryWeek>('GET', `/me/diary?${q({ studentId, weekOf })}`),
    assignments: (studentId: string, status: HomeworkFilter) => send<{ items: MyAssignmentSummary[] }>('GET', `/me/assignments?${q({ studentId, status })}`).then((r) => r.items),
    assignment: (studentId: string, id: string) => send<MyAssignment>('GET', `/me/assignments/${encodeURIComponent(id)}?${q({ studentId })}`),
    submit: (studentId: string, id: string, text: string) => send<MyAssignment>('PUT', `/me/assignments/${encodeURIComponent(id)}/submission`, { studentId, text }),
  };
}

export type MyStudyApi = ReturnType<typeof createMyStudyApi>;
