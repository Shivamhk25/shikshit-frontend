import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * FEE-17 Fee collection register and FEE-07 Fee insights (backend api/openapi/modules/fee-reports.yaml). Both are read
 * from one ledger with the counter's rules, so a class's insight figures equal its register totals. Money is paise.
 * Late fees are not part of billed or due; the insights report late fees paid as penalty.
 */

export const PAGE_SIZE = 50;

export type RegisterStatus = 'paid' | 'partial' | 'unpaid';

export const REGISTER_STATUSES: { value: RegisterStatus; label: string }[] = [
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Part paid' },
  { value: 'paid', label: 'Paid' },
];

export interface RegisterRow {
  studentId: string;
  studentName: string;
  registrationCode: string;
  className: string;
  sectionName: string;
  rollNumber: string | null;
  billed: number;
  concession: number;
  net: number;
  paid: number;
  /** Late fees accrued today and not yet paid; part of due. */
  lateFee: number;
  due: number;
  status: RegisterStatus;
}

export interface RegisterPage {
  items: RegisterRow[];
  page: { total: number };
  totals: { students: number; billed: number; concession: number; net: number; paid: number; lateFee: number; due: number };
  scheduleName: string;
  dueDate: string;
  yearName: string;
}

export interface RegisterQuery {
  scheduleId: string;
  classId?: string;
  sectionId?: string;
  status?: string;
  search?: string;
  sort?: string;
  page?: number;
}

export function buildRegisterQuery(q: RegisterQuery): string {
  const p = new URLSearchParams({ scheduleId: q.scheduleId, page: String(q.page ?? 1), pageSize: String(PAGE_SIZE) });
  for (const k of ['classId', 'sectionId', 'status', 'sort'] as const) {
    const v = q[k];
    if (v) p.set(k, v);
  }
  if (q.search?.trim()) p.set('q', q.search.trim());
  return p.toString();
}

export interface Figures {
  billed: number;
  concession: number;
  net: number;
  collected: number;
  /** Late fees accrued today and not yet paid; part of outstanding. */
  lateFeeDue: number;
  outstanding: number;
}

export interface Slice {
  id: string;
  name: string;
  dueDate: string | null;
  figures: Figures;
}

export interface FeeDashboard {
  yearId: string;
  yearName: string;
  figures: Figures;
  penalty: number;
  refunded: number;
  efficiencyBp: number;
  byClass: Slice[];
  bySchedule: Slice[];
}

export interface FeeTrend {
  yearId: string;
  yearName: string;
  months: { month: string; collected: number; refunded: number }[];
}

/** 4636 basis points as "46.4%". */
export function formatBp(bp: number): string {
  return `${(bp / 100).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
}

/** "2026-04" as "Apr 2026". */
export function monthName(m: string): string {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2000, (mo ?? 1) - 1, 1)).toLocaleString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Share of a slice's net that was collected, in basis points; 0 when nothing is billed. */
export function sliceBp(f: Figures): number {
  return f.net > 0 ? Math.floor((f.collected * 10000) / f.net) : 0;
}

export class ReportError extends Error {}

export function createReportsApi(session: Session) {
  const get = async <T>(path: string): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`);
    } catch {
      throw new ReportError('Cannot reach the server. Check your connection, then try again.');
    }
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { detail?: string; errors?: { message: string }[] };
      throw new ReportError(res.status === 403 ? 'You do not have permission to see this.' : p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong. Please try again.');
    }
    return (await res.json()) as T;
  };
  const yc = (yearId: string, classId: string) => {
    const p = new URLSearchParams();
    if (yearId) p.set('yearId', yearId);
    if (classId) p.set('classId', classId);
    const s = p.toString();
    return s ? `?${s}` : '';
  };
  return {
    register: (q: RegisterQuery) => get<RegisterPage>(`/fee-collection-register?${buildRegisterQuery(q)}`),
    dashboard: (yearId: string, classId: string) => get<FeeDashboard>(`/fee-insights/dashboard${yc(yearId, classId)}`),
    trend: (yearId: string, classId: string) => get<FeeTrend>(`/fee-insights/trend${yc(yearId, classId)}`),
    options: async (endpoint: string) => (await get<{ items: Record<string, string>[] }>(`${endpoint}?page=1&pageSize=200`)).items,
  };
}
