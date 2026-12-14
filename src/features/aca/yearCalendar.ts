import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { MyChildError } from '../slf/myChild';
import { currentMonth, shiftMonth } from '../slf/calendar';

/** ACA-02 Academic year calendar (backend api/openapi/modules/aca-year-calendar.yaml): answer shapes, the call and the
 * small date rules the screen needs. Dates are calendar dates ('YYYY-MM-DD'), compared as strings. */

export type CalendarKind = 'term' | 'holiday' | 'event' | 'exam';
export const KINDS: readonly CalendarKind[] = ['term', 'holiday', 'event', 'exam'];
export const KIND_LABELS: Record<CalendarKind, string> = { term: 'Terms', holiday: 'Holidays', event: 'Events', exam: 'Exams' };
export const KIND_SINGULAR: Record<CalendarKind, string> = { term: 'Term', holiday: 'Holiday', event: 'Event', exam: 'Exam' };
const COUNT_KEY: Record<CalendarKind, keyof CalendarCounts> = { term: 'terms', holiday: 'holidays', event: 'events', exam: 'exams' };

export interface CalendarCounts { terms: number; holidays: number; events: number; exams: number }
export interface CalendarEntry { kind: CalendarKind; id: string; title: string; subtype: string | null; startDate: string; endDate: string }
export interface YearCalendar {
  yearId: string; yearName: string; startDate: string; endDate: string; from: string; to: string;
  counts: CalendarCounts; items: CalendarEntry[]; page: { number: number; size: number; total: number };
}
export interface YearOption { id: string; name: string; startDate: string; endDate: string; isCurrent?: boolean }

export const countOf = (c: CalendarCounts, kind: CalendarKind): number => c[COUNT_KEY[kind]];
export const totalOf = (c: CalendarCounts): number => c.terms + c.holidays + c.events + c.exams;

/** Entries that cover `iso` (start and end both included). */
export const entriesOn = (items: readonly CalendarEntry[], iso: string): CalendarEntry[] => items.filter((e) => e.startDate <= iso && iso <= e.endDate);

/** The year to open first: the current one, else the one holding today, else the latest. */
export function pickYear(years: readonly YearOption[], today: string): YearOption | undefined {
  return years.find((y) => y.isCurrent) ?? years.find((y) => y.startDate <= today && today <= y.endDate) ?? [...years].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

/** `month` kept inside the year's months; falls back to the year's first month when it lies outside. */
export function clampMonth(month: string, year: Pick<YearOption, 'startDate' | 'endDate'>): string {
  const first = year.startDate.slice(0, 7);
  const last = year.endDate.slice(0, 7);
  return month < first ? first : month > last ? last : month;
}

export function openingMonth(year: YearOption, now = new Date()): string {
  return clampMonth(currentMonth(now), year);
}

/** Previous or next month, or null when it falls outside the academic year. */
export function stepMonth(month: string, by: -1 | 1, year: Pick<YearOption, 'startDate' | 'endDate'>): string | null {
  const next = shiftMonth(month, by);
  return next === clampMonth(next, year) ? next : null;
}

export const isSingleDay = (e: CalendarEntry): boolean => e.startDate === e.endDate;

export const subtypeText = (e: CalendarEntry): string => (e.subtype ? e.subtype.replace(/_/g, ' ') : '');

export function createYearCalendarApi(session: Session) {
  const call = async <T>(path: string): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`);
    } catch {
      throw new MyChildError('Cannot reach the server. Check your connection.', 0);
    }
    if (!res.ok) throw new MyChildError(res.status === 403 ? 'You do not have access to this calendar.' : 'The calendar could not be loaded.', res.status);
    return (await res.json()) as T;
  };
  return {
    years: async (): Promise<YearOption[]> => (await call<{ items: YearOption[] }>('/academic-years?page=1&pageSize=200&sort=startDate')).items,
    overview: (yearId: string, month: string, kind: CalendarKind | '') => {
      const q = new URLSearchParams({ yearId, month, page: '1', pageSize: '200' });
      if (kind) q.set('kind', kind);
      return call<YearCalendar>(`/academic-year-calendar/overview?${q.toString()}`);
    },
  };
}
