import type { AbsenceStage, AttendanceCategory, MyAttendanceDay, MyAttendanceSummary } from './myChild';

/**
 * Calendar logic for SLF-03. Dates from the server are calendar dates ('YYYY-MM-DD'), so they are always read as
 * local dates (new Date(y, m - 1, d)); new Date('YYYY-MM-DD') would read UTC midnight and can shift the day.
 */

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

export function parseDay(iso: string): CalendarDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? { year, month, day } : null;
}

function localDate(iso: string): Date | null {
  const p = parseDay(iso);
  return p ? new Date(p.year, p.month - 1, p.day) : null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today in India as 'YYYY-MM-DD' (schools mark attendance on Indian dates). */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export function currentMonth(now = new Date()): string {
  return todayIso(now).slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export interface GridCell {
  iso: string;
  day: number;
}

/** Weeks of the month, Monday first; null pads the days before the 1st and after the last day. */
export function monthGrid(month: string): (GridCell | null)[][] {
  const [y, m] = month.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const cells: (GridCell | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= count; d++) cells.push({ iso: `${month}-${pad(d)}`, day: d });
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export function formatMonth(month: string): string {
  const d = localDate(`${month}-01`);
  return d ? d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : month;
}

/** '3 March 2026'; `withYear: false` gives '3 March'. */
export function formatDate(iso: string, withYear = true): string {
  const d = localDate(iso);
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) }) : iso;
}

export function formatRange(first: string, last: string): string {
  return first === last ? formatDate(first) : `${formatDate(first)} to ${formatDate(last)}`;
}

/** The teacher's note on a day, trimmed; null when there is none or it is blank. */
export function dayNote(entry: MyAttendanceDay | undefined): string | null {
  const n = entry?.note?.trim();
  return n ? n : null;
}

export const LEAVE_LABELS = { approved: 'Leave approved', pending: 'Leave asked for' } as const;

/** What a screen reader hears for one day: "3 March, Absent, left early, leave approved, note: Fever". */
export function dayLabel(iso: string, entry: MyAttendanceDay | undefined, isToday = false, leave: keyof typeof LEAVE_LABELS | null = null): string {
  const parts = [formatDate(iso, false)];
  if (entry) parts.push(entry.statusName);
  if (entry?.earlyCheckout) parts.push('left early');
  if (leave) parts.push(LEAVE_LABELS[leave].toLowerCase());
  const note = dayNote(entry);
  if (note) parts.push(`note: ${note}`);
  if (isToday) parts.push('today');
  return parts.join(', ');
}

/** The month's notes from school in date order, for the list under the grid. */
export function monthNotes(days: readonly MyAttendanceDay[]): { date: string; note: string }[] {
  return days
    .flatMap((d) => {
      const note = dayNote(d);
      return note ? [{ date: d.date, note }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const STAGE_LABELS: Record<AbsenceStage, string> = { reported: 'Reported', excused: 'Excused', not_excused: 'Not excused' };

const CATEGORY_ORDER: AttendanceCategory[] = ['present', 'late', 'half_day', 'excused', 'absent', 'holiday'];

export interface LegendItem {
  statusName: string;
  shortName: string | null;
  color: string;
}

/** One entry per status used this month, in a fixed category order so the legend does not jump between months. */
export function legend(days: readonly MyAttendanceDay[]): LegendItem[] {
  const seen = new Map<string, MyAttendanceDay>();
  for (const d of days) if (!seen.has(d.statusName)) seen.set(d.statusName, d);
  return [...seen.values()]
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.statusName.localeCompare(b.statusName))
    .map(({ statusName, shortName, color }) => ({ statusName, shortName, color }));
}

export function summaryItems(s: MyAttendanceSummary): { label: string; value: number }[] {
  return [
    { label: 'Days marked', value: s.marked },
    { label: 'Present', value: s.present },
    { label: 'Absent', value: s.absent },
    { label: 'Late', value: s.late },
    { label: 'Excused', value: s.excused },
    { label: 'Half day', value: s.halfDay },
    { label: 'Holiday', value: s.holiday },
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const INK = luminance('#0D1A2D'); // brand ink deep, the dark text choice

/** Which text reads better on a school-chosen status colour: 'dark' (ink) or 'light' (white). Null when not a colour. */
export function textTone(color: string): 'dark' | 'light' | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return null;
  const l = luminance(color);
  return contrast(l, INK) >= contrast(l, 1) ? 'dark' : 'light';
}

/** Roving focus over the days of the month: arrows move by a day or a week, Home and End go to the week's ends. */
export function moveFocus(index: number, key: string, count: number, offset: number): number | null {
  const weekStart = index - ((index + offset) % 7);
  const next =
    key === 'ArrowLeft' ? index - 1
    : key === 'ArrowRight' ? index + 1
    : key === 'ArrowUp' ? index - 7
    : key === 'ArrowDown' ? index + 7
    : key === 'Home' ? Math.max(0, weekStart)
    : key === 'End' ? Math.min(count - 1, weekStart + 6)
    : null;
  if (next === null) return null;
  return Math.min(count - 1, Math.max(0, next));
}
