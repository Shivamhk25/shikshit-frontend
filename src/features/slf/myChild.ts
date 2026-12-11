import type { AccessPayload, NavNode } from '@shikshit/shared/access';
import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/** SLF-01 and SLF-03: what a parent account sees about its own children. */

export type Relation = 'father' | 'mother' | 'guardian' | 'grandparent' | 'sibling' | 'other';

export interface MyChild {
  studentId: string;
  name: string;
  registrationCode: string;
  relation: Relation;
}

export interface MyChildEnrollment {
  yearName: string;
  className: string;
  sectionName: string;
  rollNumber: string | null;
}

export interface MyChildProfile extends Omit<MyChild, 'relation'> {
  /** The parent's relation to the child; null when a student reads their own profile. */
  relation: Relation | null;
  gender: 'male' | 'female' | 'other';
  dateOfBirth: string;
  admissionDate: string | null;
  status: 'active' | 'paused' | 'transferred' | 'alumni';
  enrollment: MyChildEnrollment | null;
}

export type AttendanceCategory = 'present' | 'absent' | 'late' | 'excused' | 'half_day' | 'holiday';

export interface MyAttendanceDay {
  date: string;
  statusName: string;
  shortName: string | null;
  category: AttendanceCategory;
  color: string;
  earlyCheckout: boolean;
  /** The teacher's note on that day's mark, plain text; parents see it (A-35). */
  note: string | null;
  /** SLF-08: leave covering the day (only on days with a mark); it never changes the mark (A-38). */
  leave?: 'pending' | 'approved' | null;
}

export type AbsenceStage = 'reported' | 'excused' | 'not_excused';

export interface MyAbsenceReport {
  code: string;
  reason: string;
  firstDayAway: string;
  lastDayAway: string;
  stage: AbsenceStage;
}

export interface MyAttendanceSummary {
  marked: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  halfDay: number;
  holiday: number;
}

export interface MyAttendanceCalendar {
  studentId: string;
  month: string;
  days: MyAttendanceDay[];
  absences: MyAbsenceReport[];
  summary: MyAttendanceSummary;
}

/**
 * `status` is the HTTP status (0 when the server could not be reached). 404 means "not linked or module off"; 403
 * means the school turned this self-service feature off for parents (A-35).
 */
export class MyChildError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function getJson<T>(session: Session, path: string): Promise<T> {
  let res: Response;
  try {
    res = await session.fetch(`${API_BASE}${path}`);
  } catch {
    throw new MyChildError('Cannot reach the server. Check your connection.', 0);
  }
  if (!res.ok) {
    const message = res.status === 404 ? 'Not found.' : res.status === 403 ? 'Turned off by the school.' : 'This could not be loaded.';
    throw new MyChildError(message, res.status);
  }
  return (await res.json()) as T;
}

/** A signed link to a student's photo; it lasts 5 minutes and each request for one is audited. */
export interface PhotoLink {
  url: string;
  expiresAt: string;
}

export function createMyChildApi(session: Session) {
  return {
    /** Children linked to this account. A 404 (module off) counts as none. */
    children: async (): Promise<MyChild[]> => {
      try {
        return (await getJson<{ items: MyChild[] }>(session, '/me/children')).items;
      } catch (e) {
        if (e instanceof MyChildError && e.status === 404) return [];
        throw e;
      }
    },
    profile: (studentId: string) => getJson<MyChildProfile>(session, `/me/children/${encodeURIComponent(studentId)}/profile`),
    /** The photo link, or null when there is none (404). Other failures throw. */
    photo: async (studentId: string): Promise<PhotoLink | null> => {
      try {
        return await getJson<PhotoLink>(session, `/me/children/${encodeURIComponent(studentId)}/photo`);
      } catch (e) {
        if (e instanceof MyChildError && e.status === 404) return null;
        throw e;
      }
    },
    calendar: (studentId: string, month: string) =>
      getJson<MyAttendanceCalendar>(session, `/me/attendance-calendar?${new URLSearchParams({ studentId, month }).toString()}`),
  };
}

export type MyChildApi = ReturnType<typeof createMyChildApi>;

export const SELECTED_CHILD_KEY = 'shikshit.selectedChild';

export function storedChildId(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_CHILD_KEY);
  } catch {
    return null;
  }
}

export function storeChildId(id: string) {
  try {
    window.localStorage.setItem(SELECTED_CHILD_KEY, id);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

/** The remembered child when it is still linked, otherwise the first one; null for an account with no children. */
export function pickChild(children: readonly MyChild[], storedId: string | null): MyChild | null {
  return children.find((c) => c.studentId === storedId) ?? children[0] ?? null;
}

export const MY_CHILD_PATH = '/my-child';
export const MY_CHILD_ATTENDANCE_PATH = '/my-child/attendance';
/** SLF-04 and SLF-05; the pages live in myStudy.ts, MyDiaryPage.tsx and MyHomeworkPage.tsx. */
export const MY_CHILD_DIARY_PATH = '/my-child/diary';
export const MY_CHILD_HOMEWORK_PATH = '/my-child/homework';
/** SLF-07; the page lives in myFees.ts and MyFeesPage.tsx. */
export const MY_CHILD_FEES_PATH = '/my-fees';
/** SLF-08; the page lives in leave.ts and MyChildLeavePage.tsx. */
export const MY_CHILD_LEAVE_PATH = '/my-child/leave';

/** Who the self-service pages are for: a parent looking at a linked child, or a student looking at themselves. */
export type Audience = 'parent' | 'student';

/** The person link on the signed-in account (`/me/access` user, SLF follow-ups). Not in the shared types yet. */
export interface AccessPersonLink {
  personType?: 'student' | 'guardian' | 'staff' | null;
  studentId?: string | null;
}

/** The student record a student account belongs to, or null for any other account. */
export function selfStudent(user: AccessPayload['user'] & AccessPersonLink): { studentId: string; name: string } | null {
  return user.personType === 'student' && user.studentId ? { studentId: user.studentId, name: user.name } : null;
}

/**
 * The self-service screens are not in the server's menu (it lists staff screens by permission), so the shell adds them
 * itself after Home: "My child" for accounts with at least one linked child, "Me" for a student account. `fees` (the
 * institute has the Fees module on) adds "Fees" for parents; fees stay with the parents, so students never get it (A-35).
 */
export function withParentScreens(nav: NavNode[], audience: Audience | null, opts: { fees?: boolean } = {}): NavNode[] {
  if (!audience) return nav;
  const group: NavNode =
    audience === 'student'
      ? {
          screenId: 'my_group',
          label: 'Me',
          target: '',
          children: [
            { screenId: 'my_profile', label: 'My profile', target: MY_CHILD_PATH, children: [] },
            { screenId: 'my_attendance', label: 'My attendance', target: MY_CHILD_ATTENDANCE_PATH, children: [] },
            { screenId: 'my_leave', label: 'My leave', target: MY_CHILD_LEAVE_PATH, children: [] },
            { screenId: 'my_diary', label: 'My diary', target: MY_CHILD_DIARY_PATH, children: [] },
            { screenId: 'my_homework', label: 'My homework', target: MY_CHILD_HOMEWORK_PATH, children: [] },
          ],
        }
      : {
          screenId: 'my_child_group',
          label: 'My child',
          target: '',
          children: [
            { screenId: 'my_child', label: 'Child profile', target: MY_CHILD_PATH, children: [] },
            { screenId: 'my_child_attendance', label: 'Attendance', target: MY_CHILD_ATTENDANCE_PATH, children: [] },
            { screenId: 'my_child_leave', label: 'Leave', target: MY_CHILD_LEAVE_PATH, children: [] },
            { screenId: 'my_child_diary', label: 'Diary', target: MY_CHILD_DIARY_PATH, children: [] },
            { screenId: 'my_child_homework', label: 'Homework', target: MY_CHILD_HOMEWORK_PATH, children: [] },
            ...(opts.fees ? [{ screenId: 'my_fees', label: 'Fees', target: MY_CHILD_FEES_PATH, children: [] }] : []),
          ],
        };
  const home = nav.findIndex((n) => n.screenId === 'home');
  return [...nav.slice(0, home + 1), group, ...nav.slice(home + 1)];
}
