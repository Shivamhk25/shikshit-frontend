import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/** ATT-06 Attendance insights: figures the server computes from the saved marks. */

export interface InsightCounts {
  present: number;
  absent: number;
  late: number;
  excused: number;
  halfDay: number;
  holiday: number;
  total: number;
}

export interface InsightStudent {
  studentId: string;
  name: string;
  registrationCode: string;
  className: string;
  sectionName: string;
  statusName?: string;
  rate?: number;
  days?: number;
}

export interface AttendanceInsights {
  from: string;
  to: string;
  threshold: number;
  registers: number;
  counts: InsightCounts;
  rate: number | null;
  trend: { date: string; counts: InsightCounts; rate: number | null }[];
  absentees: InsightStudent[];
  defaulters: InsightStudent[];
}

export interface InsightFilters {
  yearId: string;
  classId: string;
  from: string;
  to: string;
  threshold: number;
}

export class InsightsError extends Error {}

export function createAttendanceInsightsApi(session: Session) {
  return {
    get: async (f: InsightFilters): Promise<AttendanceInsights> => {
      const p = new URLSearchParams({ yearId: f.yearId, from: f.from, to: f.to, threshold: String(f.threshold) });
      if (f.classId) p.set('classId', f.classId);
      let res: Response;
      try {
        res = await session.fetch(`${API_BASE}/attendance-insights?${p.toString()}`);
      } catch {
        throw new InsightsError('Cannot reach the server. Check your connection.');
      }
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { errors?: { message: string }[] };
        throw new InsightsError(res.status === 403 ? 'You do not have permission to see attendance insights.' : (b.errors?.[0]?.message ?? 'The figures could not be loaded.'));
      }
      return (await res.json()) as AttendanceInsights;
    },
  };
}

export type AttendanceInsightsApi = ReturnType<typeof createAttendanceInsightsApi>;

/** YYYY-MM-DD in India, n days from now. */
export function indiaDay(n = 0, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(now.getTime() + n * 86400000));
}

/** What is wrong with the chosen dates before asking the server; empty when fine. */
export function rangeProblem(f: Pick<InsightFilters, 'from' | 'to'>): string {
  if (!f.from || !f.to) return 'Choose both dates.';
  if (f.to < f.from) return 'The end date cannot be before the start date.';
  if ((Date.parse(f.to) - Date.parse(f.from)) / 86400000 > 91) return 'Choose at most 92 days.';
  return '';
}

export const formatRate = (r: number | null | undefined) => (r === null || r === undefined ? '—' : `${r.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`);

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The figures as CSV: one row per day, then absentees and defaulters. Names stay in the file the person downloads. */
export function insightsCsv(d: AttendanceInsights): string {
  const lines = [['Date', 'Present', 'Absent', 'Late', 'Excused', 'Half day', 'Holiday', 'Total', 'Rate %'].join(',')];
  for (const t of d.trend) lines.push([t.date, t.counts.present, t.counts.absent, t.counts.late, t.counts.excused, t.counts.halfDay, t.counts.holiday, t.counts.total, t.rate ?? ''].map(cell).join(','));
  lines.push('', `Absent on ${d.to}`, ['Student', 'Code', 'Class', 'Section', 'Mark'].join(','));
  for (const s of d.absentees) lines.push([s.name, s.registrationCode, s.className, s.sectionName, s.statusName ?? ''].map(cell).join(','));
  lines.push('', `Below ${d.threshold}%`, ['Student', 'Code', 'Class', 'Section', 'Rate %', 'Days'].join(','));
  for (const s of d.defaulters) lines.push([s.name, s.registrationCode, s.className, s.sectionName, s.rate ?? '', s.days ?? ''].map(cell).join(','));
  return lines.join('\n') + '\n';
}
