import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/** FEE-01 Fee collection: what a student owes for a schedule, and posting a counter payment. Money is paise (INR). */

export interface RosterStudent {
  studentId: string;
  name: string;
  registrationCode: string;
  rollNumber: string | null;
  totalDue: number;
  paid: number;
}

export interface DueLine {
  feeTypeId: string;
  code: string;
  name: string;
  categoryName: string;
  gross: number;
  concession: number;
  net: number;
  paid: number;
  due: number;
}

export interface FeeDues {
  studentId: string;
  studentName: string;
  registrationCode: string;
  className: string;
  sectionName: string;
  scheduleId: string;
  scheduleName: string;
  dueDate: string;
  paidOn: string;
  lines: DueLine[];
  lateFees: { ruleId: string; code: string; amount: number; paid: number; due: number }[];
  totalDue: number;
}

export type Method = 'cash' | 'card' | 'upi' | 'cheque';

export const METHODS: { value: Method; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'cheque', label: 'Cheque' },
];

export interface FeeReceipt {
  id: string;
  number: string;
  studentName: string;
  registrationCode: string;
  className: string;
  sectionName: string;
  scheduleName: string;
  yearName: string;
  method: Method;
  paidOn: string;
  reference: string | null;
  note: string | null;
  collectedBy: string | null;
  amount: number;
  lines: { kind: 'fee' | 'late_fee'; label: string; amount: number }[];
}

export interface PaymentInput {
  studentId: string;
  scheduleId: string;
  method: Method;
  amount: number;
  paidOn: string;
  reference: string | null;
  note: string | null;
}

export class CollectionError extends Error {
  constructor(
    readonly kind: 'offline' | 'refused',
    readonly fields: Record<string, string>,
    message: string,
  ) {
    super(message);
  }
}

export function createCollectionApi(session: Session) {
  const call = async <T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new CollectionError('offline', {}, 'Cannot reach the server. Check your connection, then try again: the payment will not be taken twice.');
    }
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { code?: string; detail?: string; errors?: { field: string; message: string }[] };
      const fields: Record<string, string> = {};
      for (const e of p.errors ?? []) fields[e.field] ??= e.message;
      const message =
        res.status === 403 ? 'You do not have permission to do this.' : p.code === 'idempotency_key_reused' ? 'This payment was already sent with different details. Start again.' : Object.values(fields)[0] ?? p.detail ?? 'Something went wrong. Please try again.';
      throw new CollectionError('refused', fields, message);
    }
    return (await res.json()) as T;
  };
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString();
  const pdfAt = async (path: string): Promise<Blob> => {
    const res = await session.fetch(`${API_BASE}${path}`);
    if (!res.ok) throw new CollectionError('refused', {}, res.status === 422 ? 'The PDF cannot show some of the text. Print the receipt from this page instead.' : 'The PDF could not be made.');
    return res.blob();
  };
  return {
    roster: (scheduleId: string, classId: string, sectionId: string) => call<{ items: RosterStudent[] }>('GET', `/fee-collection/roster?${q({ scheduleId, classId, sectionId })}`).then((r) => r.items),
    dues: (scheduleId: string, studentId: string, paidOn: string) => call<FeeDues>('GET', `/fee-collection/dues?${q({ scheduleId, studentId, paidOn })}`),
    /** The same key must be sent again when retrying the same payment, so it is never taken twice. */
    pay: (key: string, p: PaymentInput) => call<FeeReceipt>('POST', '/fee-collection/payments', p, { 'Idempotency-Key': key }),
    receiptPdf: (id: string): Promise<Blob> => pdfAt(`/fee-collection/receipts/${encodeURIComponent(id)}/receipt.pdf`),
    /** The same PDF for people who see payments but not the counter. */
    paymentPdf: (id: string): Promise<Blob> => pdfAt(`/payments/${encodeURIComponent(id)}/receipt.pdf`),
    options: async (endpoint: string) => (await call<{ items: Record<string, string>[] }>('GET', `${endpoint}?page=1&pageSize=200`)).items,
  };
}

export type CollectionApi = ReturnType<typeof createCollectionApi>;

/** A new key for one payment attempt; reused until that payment is posted or abandoned. */
export function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** What must be fixed before sending, or ''. amount is in paise. */
export function paymentProblem(amount: number, totalDue: number, method: Method, reference: string): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter the amount received.';
  if (amount > totalDue) return 'This is more than is due.';
  if (method === 'cheque' && !reference.trim()) return 'Enter the cheque number.';
  return '';
}
