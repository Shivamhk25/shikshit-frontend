import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/** ATT-01 Capture attendance: the roster of one class section on one day, and the bulk save of its marks. */

export type AttendanceCategory = 'present' | 'absent' | 'late' | 'excused' | 'half_day' | 'holiday';

export interface CaptureStatus {
  id: string;
  code: string;
  name: string;
  category: AttendanceCategory;
  color: string;
  isDefault: boolean;
}

export interface CaptureStudent {
  studentId: string;
  name: string;
  registrationCode: string;
  rollNumber: string | null;
  /** The saved mark, or the default status when not yet marked. */
  statusId: string | null;
  marked: boolean;
  earlyCheckout: boolean;
  note: string | null;
  /** SLF-08: an approved leave request covers the day. Only a hint; the mark stays the teacher's (A-38). Absent from servers before SLF-08. */
  onApprovedLeave?: boolean;
}

export interface CaptureSheet {
  year: { id: string; name: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
  date: string;
  register: { id: string; code: string } | null;
  statuses: CaptureStatus[];
  students: CaptureStudent[];
  /** The day is past its cut-off. */
  locked: boolean;
  locksAt: string;
  /** Whether this person may save this day now. */
  editable: boolean;
}

export interface AttendanceSettings {
  cutoffTime: string;
  lockAfterDays: number;
  updatedAt: string | null;
}

export interface CaptureRow {
  studentId: string;
  statusId: string;
  earlyCheckout: boolean;
  note: string | null;
}

export interface CaptureSave {
  yearId: string;
  classId: string;
  sectionId: string;
  date: string;
  rows: CaptureRow[];
}

export interface CaptureResult {
  registerId: string;
  registerCode: string;
  created: number;
  updated: number;
  unchanged: number;
  /** Parent accounts told their child was marked absent. */
  notified: number;
}

/** What the person has changed on the sheet, per student. */
export type Marks = Record<string, { statusId?: string; earlyCheckout?: boolean }>;

export class CaptureError extends Error {
  constructor(
    readonly status: number,
    readonly fields: Record<string, string>,
    message: string,
  ) {
    super(message);
  }
}

async function readFailure(res: Response): Promise<CaptureError> {
  let p: { code?: string; detail?: string; errors?: { field: string; message: string }[] } = {};
  try {
    p = (await res.json()) as typeof p;
  } catch {
    /* not JSON */
  }
  const fields: Record<string, string> = {};
  for (const e of p.errors ?? []) fields[e.field] ??= e.message;
  let message: string;
  if (res.status === 403 && p.code !== 'school_wide_only') message = p.code === 'read_only_visit' ? 'Nothing can be changed during a read-only support visit.' : 'You do not have permission to do this.';
  else if (res.status === 409 && p.code === 'locked') message = 'This day is locked. Ask the principal to change it.';
  else if (res.status === 403 && p.code === 'school_wide_only') message = 'Only a school-wide role may change when attendance locks.';
  else if (res.status === 404) message = 'This class section is not one of yours, or it does not exist for that year.';
  else message = Object.values(fields)[0] ?? p.detail ?? 'Something went wrong. Please try again.';
  return new CaptureError(res.status, fields, message);
}

export function createCaptureApi(session: Session) {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new CaptureError(0, {}, 'Cannot reach the server. Check your connection.');
    }
    if (!res.ok) throw await readFailure(res);
    return (await res.json()) as T;
  };
  return {
    sheet: (yearId: string, classId: string, sectionId: string, date: string) => {
      const p = new URLSearchParams({ yearId, classId, sectionId, date });
      return call<CaptureSheet>('GET', `/capture-attendance?${p.toString()}`);
    },
    save: (f: CaptureSave) => call<CaptureResult>('PUT', '/capture-attendance', f),
    settings: () => call<AttendanceSettings>('GET', '/attendance-settings'),
    saveSettings: (f: { cutoffTime: string; lockAfterDays: number }) => call<AttendanceSettings>('PUT', '/attendance-settings', f),
    options: async (endpoint: '/academic-years' | '/classes'): Promise<{ id: string; name: string }[]> =>
      (await call<{ items: { id: string; name: string }[] }>('GET', `${endpoint}?page=1&pageSize=200`)).items,
    classSections: async (yearId: string): Promise<{ classId: string; sectionId: string; sectionName: string }[]> => {
      const p = new URLSearchParams({ yearId, page: '1', pageSize: '200', sort: 'sectionName' });
      const r = await call<{ items: { classId: string; yearId: string; sectionId: string; sectionName: string }[] }>('GET', `/class-section-mappings?${p.toString()}`);
      return r.items.filter((m) => m.yearId === yearId);
    },
  };
}

export type CaptureApi = ReturnType<typeof createCaptureApi>;

/** The mark shown for a student: what the person picked, else what the server has (or the default). */
export function shownStatus(s: CaptureStudent, marks: Marks): string | null {
  return marks[s.studentId]?.statusId ?? s.statusId;
}

/**
 * The rows to send. Every student is sent on the first save of a day (so the defaults are recorded); later saves
 * send only students whose mark differs from the server or who were never marked.
 */
export function rowsToSave(sheet: CaptureSheet, marks: Marks): CaptureRow[] {
  const rows: CaptureRow[] = [];
  for (const s of sheet.students) {
    const statusId = shownStatus(s, marks);
    if (!statusId) continue;
    const earlyCheckout = marks[s.studentId]?.earlyCheckout ?? s.earlyCheckout;
    if (s.marked && statusId === s.statusId && earlyCheckout === s.earlyCheckout) continue;
    rows.push({ studentId: s.studentId, statusId, earlyCheckout, note: s.note });
  }
  return rows;
}

/** Sets every student to one status (for example "all present"). */
export function markAll(sheet: CaptureSheet, marks: Marks, statusId: string): Marks {
  const out: Marks = { ...marks };
  for (const s of sheet.students) out[s.studentId] = { ...out[s.studentId], statusId };
  return out;
}

/** How many students show each status, for the counters above the list. */
export function countByStatus(sheet: CaptureSheet, marks: Marks): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sheet.students) {
    const id = shownStatus(s, marks);
    if (id) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/** How a save went, for the toast. */
export function saveSummary(r: CaptureResult): string {
  const parts = [r.created && `${r.created} marked`, r.updated && `${r.updated} changed`, r.unchanged && `${r.unchanged} unchanged`, r.notified && `${r.notified} ${r.notified === 1 ? 'parent' : 'parents'} told of an absence`].filter(Boolean);
  return `Attendance saved (${r.registerCode})${parts.length ? `: ${parts.join(', ')}` : ''}.`;
}

/** When a day locks, in words for India time, for example "1 Jul, 23:59". */
export function lockWords(sheet: Pick<CaptureSheet, 'locked' | 'locksAt'>): string {
  const at = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(sheet.locksAt));
  return sheet.locked ? `Locked since ${at}` : `Locks at ${at}`;
}

/** Today in India, as YYYY-MM-DD. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}
