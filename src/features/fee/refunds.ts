import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * FEE-16 Payment refunds (backend api/openapi/modules/fee-refunds.yaml). A cancellation voids a whole payment (its
 * fees are owed again); a refund gives money back on refundable fees only (the fee stays settled). Both are numbered,
 * cannot be changed, and need an Idempotency-Key: the same key is sent again when retrying after a lost connection.
 */

export const PAGE_SIZE = 25;

export type RefundKind = 'refund' | 'cancellation';
/** requested: waiting for a second Accountant's approval; only an approved one changes money. */
export type RefundStatus = 'requested' | 'approved' | 'rejected' | 'cancelled';

export const REFUND_STATUSES: { value: RefundStatus; label: string }[] = [
  { value: 'requested', label: 'Waiting for approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Withdrawn' },
];

export function refundStatusLabel(s: string): string {
  return REFUND_STATUSES.find((x) => x.value === s)?.label ?? s;
}
export type RefundMethod = 'cash' | 'upi' | 'card' | 'cheque' | 'bank_transfer';

export const REFUND_METHODS: { value: RefundMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
];

export interface FeeRefund {
  id: string;
  number: string;
  receiptId: string;
  receiptNumber: string;
  studentName: string;
  registrationCode: string;
  yearName: string;
  kind: RefundKind;
  status: RefundStatus;
  amount: number;
  refundedOn: string;
  method: RefundMethod;
  reference: string | null;
  reason: string;
  refundedBy: string | null;
  decidedBy: string | null;
  lines: { feeTypeId: string; name: string; amount: number }[];
}

export interface RefundOptions {
  receiptId: string;
  number: string;
  amount: number;
  refunded: number;
  cancelled: boolean;
  cancellable: boolean;
  lines: { feeTypeId: string; name: string; isRefundable: boolean; paid: number; refunded: number; refundable: number }[];
}

export interface RefundInput {
  receiptId: string;
  kind: RefundKind;
  refundedOn: string;
  method: RefundMethod;
  reference: string | null;
  reason: string;
  lines?: { feeTypeId: string; amount: number }[];
}

export interface RefundQuery {
  page?: number;
  sort?: string;
  search?: string;
  kind?: string;
  status?: string;
}

export function buildRefundQuery(q: RefundQuery): string {
  const p = new URLSearchParams({ page: String(q.page ?? 1), pageSize: String(PAGE_SIZE) });
  if (q.sort) p.set('sort', q.sort);
  if (q.search?.trim()) p.set('q', q.search.trim());
  if (q.kind) p.set('kind', q.kind);
  if (q.status) p.set('status', q.status);
  return p.toString();
}

/**
 * What must be fixed before sending, or ''. amounts maps fee type id to paise (NaN when the typed text is not a number);
 * only refundable lines count.
 */
export function refundProblem(kind: RefundKind, o: RefundOptions, amounts: Record<string, number>, method: RefundMethod, reference: string, reason: string): string {
  if (o.cancelled) return 'This payment is already cancelled.';
  if (!reason.trim()) return 'Enter the reason.';
  if ((method === 'cheque' || method === 'bank_transfer') && !reference.trim()) return 'Enter the cheque number or bank transfer reference.';
  if (kind === 'cancellation') return o.cancellable ? '' : 'Part of this payment was already refunded (or a refund is waiting for approval), so it cannot be cancelled.';
  let any = false;
  for (const l of o.lines) {
    const a = amounts[l.feeTypeId];
    if (a === undefined || (!Number.isNaN(a) && a === 0)) continue;
    if (Number.isNaN(a) || a < 0) return `Enter a valid amount for ${l.name}.`;
    if (a > l.refundable) return `At most the refundable amount of ${l.name} can be given back.`;
    any = true;
  }
  return any ? '' : 'Enter an amount for at least one refundable fee.';
}

/** The lines to send for a refund: refundable fees with an amount above zero. */
export function refundLines(o: RefundOptions, amounts: Record<string, number>): { feeTypeId: string; amount: number }[] {
  return o.lines.filter((l) => l.refundable > 0 && (amounts[l.feeTypeId] ?? 0) > 0).map((l) => ({ feeTypeId: l.feeTypeId, amount: amounts[l.feeTypeId] ?? 0 }));
}

export class RefundError extends Error {
  constructor(
    readonly kind: 'offline' | 'refused',
    message: string,
  ) {
    super(message);
  }
}

export function createRefundsApi(session: Session) {
  const call = async <T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new RefundError('offline', 'Cannot reach the server. Check your connection, then try again: the refund will not be given twice.');
    }
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { code?: string; detail?: string; errors?: { message: string }[] };
      throw new RefundError(
        'refused',
        res.status === 403 ? 'You do not have permission to do this.' : p.code === 'idempotency_key_reused' ? 'This refund was already sent with different details. Start again.' : p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong. Please try again.',
      );
    }
    return (await res.json()) as T;
  };
  return {
    list: (q: RefundQuery) => call<{ items: FeeRefund[]; page: { total: number }; totalAmount: number }>('GET', `/payment-refunds?${buildRefundQuery(q)}`),
    get: (id: string) => call<FeeRefund>('GET', `/payment-refunds/${encodeURIComponent(id)}`),
    options: (paymentId: string) => call<RefundOptions>('GET', `/payments/${encodeURIComponent(paymentId)}/refund-options`),
    /** Reuse the key when retrying the same refund, so it is never given twice. */
    post: (key: string, input: RefundInput) => call<FeeRefund>('POST', '/payment-refunds', input, { 'Idempotency-Key': key }),
  };
}
