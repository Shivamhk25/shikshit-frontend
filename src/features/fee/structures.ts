import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { fromHundredths, toHundredths } from './money';

/** FEE-11 Fee structures: the amount (paise) of each fee type for one class in one academic year. */

export interface FeeStructureRow {
  feeTypeId: string;
  feeTypeCode: string;
  feeTypeName: string;
  categoryName: string;
  frequency: string;
  status: 'active' | 'inactive';
  amount: number | null;
}

export interface FeeStructure {
  yearId: string;
  yearName: string;
  classId: string;
  className: string;
  currency: string;
  total: number;
  rows: FeeStructureRow[];
}

export interface StructureResult {
  created: number;
  updated: number;
  removed: number;
  unchanged: number;
}

export const FREQUENCY_LABEL: Record<string, string> = { once: 'Once', monthly: 'Monthly', quarterly: 'Quarterly', half_yearly: 'Half yearly', annually: 'Annually' };

export class StructureError extends Error {
  constructor(readonly fields: Record<string, string>, message: string) {
    super(message);
  }
}

export function createStructureApi(session: Session) {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new StructureError({}, 'Cannot reach the server. Check your connection.');
    }
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { errors?: { field: string; message: string }[] };
      const fields: Record<string, string> = {};
      for (const e of p.errors ?? []) fields[e.field] ??= e.message;
      throw new StructureError(fields, res.status === 403 ? 'You do not have permission to do this.' : (Object.values(fields)[0] ?? 'Something went wrong. Please try again.'));
    }
    return (await res.json()) as T;
  };
  return {
    get: (yearId: string, classId: string) => call<FeeStructure>('GET', `/fee-structures?${new URLSearchParams({ yearId, classId }).toString()}`),
    save: (yearId: string, classId: string, items: { feeTypeId: string; amount: number | null }[]) => call<StructureResult>('PUT', '/fee-structures', { yearId, classId, items }),
    options: async (endpoint: '/academic-years' | '/classes') => (await call<{ items: { id: string; name: string }[] }>('GET', `${endpoint}?page=1&pageSize=200`)).items,
  };
}

export type StructureApi = ReturnType<typeof createStructureApi>;

/** What the person typed, per fee type, in rupees ('' = not set up). */
export type Drafts = Record<string, string>;

export const shownAmount = (r: FeeStructureRow, drafts: Drafts) => drafts[r.feeTypeId] ?? fromHundredths(r.amount);

/** The items to send: only fee types whose amount differs from the server. NaN marks a value that is not a number. */
export function changedItems(rows: FeeStructureRow[], drafts: Drafts): { feeTypeId: string; amount: number | null }[] {
  const out: { feeTypeId: string; amount: number | null }[] = [];
  for (const r of rows) {
    if (!(r.feeTypeId in drafts)) continue;
    const typed = drafts[r.feeTypeId].trim();
    const amount = typed === '' ? null : toHundredths(typed);
    if (amount !== r.amount) out.push({ feeTypeId: r.feeTypeId, amount });
  }
  return out;
}

/** Problems to show before sending: not a number, zero or negative. */
export function draftProblem(typed: string): string {
  if (typed.trim() === '') return '';
  const n = toHundredths(typed);
  if (Number.isNaN(n)) return 'Enter a number.';
  if (n <= 0) return 'Enter an amount above zero, or clear it.';
  return '';
}

const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/** The class's structure as CSV, amounts in rupees. */
export function structureCsv(s: FeeStructure): string {
  const lines = [`${cell(s.className)},${cell(s.yearName)}`, 'Fee type,Code,Category,Frequency,Amount (INR),Set up'];
  for (const r of s.rows) lines.push([r.feeTypeName, r.feeTypeCode, r.categoryName, FREQUENCY_LABEL[r.frequency] ?? r.frequency, fromHundredths(r.amount), r.amount === null ? 'No' : 'Yes'].map(cell).join(','));
  lines.push(`Total,,,,${fromHundredths(s.total)},`);
  return lines.join('\n') + '\n';
}
