import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { addDays } from './leave';
import { formatDate } from './calendar';
import { MyChildError } from './myChild';

/**
 * SLF-02 Today (backend slf-today.yaml, getMyToday): the first screen of a parent or student account, for one child.
 * Each card is null when its module is off or the account lacks its permission, and is then not shown. Fees are null
 * for student accounts. Money is integer paise.
 * TODO(SLF-02): switch to the generated operation type once slf-today.yaml is merged into the contract.
 */

export type TodayTone = 'success' | 'danger' | 'warning' | 'neutral';

export interface MyToday {
  date: string;
  student: { id: string; name: string; className: string | null };
  attendance: { status: 'present' | 'absent' | 'late' | 'holiday' | 'not_marked'; label: string; tone: TodayTone; note: string | null } | null;
  fees: { currency: 'INR'; overdueTotal: number; nextDue: { scheduleName: string; dueOn: string; amount: number } | null } | null;
  notices: { unread: number; latest: { id: string; title: string; createdAt: string }[] } | null;
  events: { date: string; title: string; kind: 'holiday' | 'event' }[] | null;
}

/** True when the school shows nothing at all today (every card off), so the page says so instead of a blank area. */
export function allCardsOff(t: MyToday): boolean {
  return t.attendance === null && t.fees === null && t.notices === null && t.events === null;
}

/** 'Today', 'Tomorrow', otherwise the date without the year ('3 March'). */
export function whenLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return formatDate(date, false);
}

/** What the fee card leads with: overdue money first, then the next amount due, else nothing owed. */
export function feeHeadline(f: NonNullable<MyToday['fees']>): 'overdue' | 'next' | 'clear' {
  if (f.overdueTotal > 0) return 'overdue';
  return f.nextDue && f.nextDue.amount > 0 ? 'next' : 'clear';
}

export function unreadLine(n: number): string {
  return n === 0 ? 'No unread notices.' : n === 1 ? '1 unread notice.' : `${n} unread notices.`;
}

export function createTodayApi(session: Pick<Session, 'fetch'>) {
  return {
    get: async (studentId: string): Promise<MyToday> => {
      let res: Response;
      try {
        res = await session.fetch(`${API_BASE}/me/today?${new URLSearchParams({ studentId }).toString()}`);
      } catch {
        throw new MyChildError('Cannot reach the server. Check your connection.', 0);
      }
      if (!res.ok) throw new MyChildError(res.status === 404 ? 'Not found.' : res.status === 403 ? 'Turned off by the school.' : 'This could not be loaded.', res.status);
      return (await res.json()) as MyToday;
    },
  };
}

export type TodayApi = ReturnType<typeof createTodayApi>;
