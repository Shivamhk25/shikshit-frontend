import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * ASG-01 Assignment insights (backend api/openapi/modules/asg-insights.yaml). Only counted assignments take part:
 * published or closed, and active. The assignments and submissions lists take the same filters (`counted=true`,
 * `yearId`, `dueFrom`, `dueTo`, `classSectionId`, `subjectId`), so every figure links to a list that shows the same rows.
 * Rates are basis points (5000 = 50%), truncated by the server, and null when there is nothing to divide.
 */

export interface AssignmentFigures {
  assignments: number;
  recipients: number;
  submitted: number;
  late: number;
  pendingReview: number;
  scored: number;
  submissionBp: number | null;
  averageScoreBp: number | null;
}

export interface AssignmentSlice {
  /** Class section (mapping), teacher or subject id; YYYY-MM in the trend. */
  id: string;
  name: string;
  figures: AssignmentFigures;
}

/**
 * A teacher's slice. `drafts` is the teacher's active draft assignments for the same year and filters (founder answer
 * A-39 d): a number for school-wide callers (Principal, Admin), null for a caller limited to class sections.
 */
export interface AssignmentTeacherSlice extends AssignmentSlice {
  drafts: number | null;
}

/** Whether the by-teacher table has a Drafts column: only when the server sent counts (a school-wide caller). */
export function showsDrafts(rows: AssignmentTeacherSlice[]): boolean {
  return rows.some((r) => typeof r.drafts === 'number');
}

export interface AssignmentProgress {
  id: string;
  code: string;
  title: string;
  dueOn: string;
  lifecycle: 'published' | 'closed';
  className: string;
  sectionName: string;
  subjectName: string;
  teacherName: string;
  figures: AssignmentFigures;
}

export interface AssignmentDashboard {
  yearId: string;
  yearName: string;
  from: string | null;
  to: string | null;
  figures: AssignmentFigures;
  byClassSection: AssignmentSlice[];
  byTeacher: AssignmentTeacherSlice[];
  bySubject: AssignmentSlice[];
  recent: AssignmentProgress[];
}

export interface AssignmentTrend {
  yearId: string;
  yearName: string;
  months: AssignmentSlice[];
}

/** What the person chose; empty means "not limited" (and the current year for `yearId`). */
export interface AsgInsightFilters {
  yearId: string;
  from: string;
  to: string;
  classSectionId: string;
  subjectId: string;
}

export const NO_FILTERS: AsgInsightFilters = { yearId: '', from: '', to: '', classSectionId: '', subjectId: '' };

/** 6250 basis points as "62.5%". Truncated, so 9999 reads 99.9% and never claims everyone; null (nothing to divide) is a dash. */
export function formatBp(bp: number | null | undefined): string {
  if (bp === null || bp === undefined) return '—';
  return `${(Math.floor(bp / 10) / 10).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
}

/** The filters as the dashboard and trend query. */
export function insightsQuery(f: AsgInsightFilters): string {
  const p = new URLSearchParams();
  if (f.yearId) p.set('yearId', f.yearId);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.classSectionId) p.set('classSectionId', f.classSectionId);
  if (f.subjectId) p.set('subjectId', f.subjectId);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** What is wrong with the chosen dates before asking the server; empty when fine. Either date may be left out. */
export function rangeProblem(f: Pick<AsgInsightFilters, 'from' | 'to'>): string {
  return f.from && f.to && f.to < f.from ? 'The end date cannot be before the start date.' : '';
}

/**
 * The list behind a figure, with the figure's filters: counted only, the year the figures are for (the resolved one,
 * so "current year" links to the same year), the dates, class section and subject, then anything the figure adds.
 */
export function drillHref(list: 'assignments' | 'assignment-submissions', yearId: string, f: AsgInsightFilters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams({ counted: 'true' });
  if (yearId) p.set('yearId', yearId);
  const merged: Record<string, string> = { dueFrom: f.from, dueTo: f.to, classSectionId: f.classSectionId, subjectId: f.subjectId, ...extra };
  for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
  return `/${list}?${p.toString()}`;
}

/** A month of the trend ("2026-07") as due dates, kept inside the dates the person chose. */
export function monthRange(month: string, f: Pick<AsgInsightFilters, 'from' | 'to'>): { dueFrom: string; dueTo: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y ?? 2000, m ?? 1, 0)).getUTCDate();
  const start = `${month}-01`;
  const end = `${month}-${String(last).padStart(2, '0')}`;
  return { dueFrom: f.from && f.from > start ? f.from : start, dueTo: f.to && f.to < end ? f.to : end };
}

export class AsgInsightsError extends Error {}

export function createAsgInsightsApi(session: Session) {
  const get = async <T>(path: string): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`);
    } catch {
      throw new AsgInsightsError('Cannot reach the server. Check your connection, then try again.');
    }
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string; errors?: { message: string }[] };
      throw new AsgInsightsError(res.status === 403 ? 'You do not have permission to see assignment insights.' : (b.errors?.[0]?.message ?? b.detail ?? 'The figures could not be loaded.'));
    }
    return (await res.json()) as T;
  };
  return {
    dashboard: (f: AsgInsightFilters) => get<AssignmentDashboard>(`/assignment-insights/dashboard${insightsQuery(f)}`),
    trend: (f: AsgInsightFilters) => get<AssignmentTrend>(`/assignment-insights/trend${insightsQuery(f)}`),
    options: async (endpoint: string) => (await get<{ items: Record<string, unknown>[] }>(`${endpoint}?page=1&pageSize=200`)).items,
  };
}

export type AsgInsightsApi = ReturnType<typeof createAsgInsightsApi>;
