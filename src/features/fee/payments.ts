import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import type { FeeReceipt, Method } from './collection';

/**
 * FEE-15 Payments (backend api/openapi/modules/fee-payments.yaml): the receipts posted at the fee counter, read-only.
 * Money is integer paise. `totalAmount` is what every payment matching the filters kept (not only the page shown):
 * cancelled payments count nothing and refunds are taken off.
 */

export const PAGE_SIZE = 25;

export interface Payment {
  id: string;
  number: string;
  studentId: string;
  studentName: string;
  registrationCode: string;
  scheduleName: string;
  yearName: string;
  method: Method;
  paidOn: string;
  reference: string | null;
  collectedBy: string | null;
  amount: number;
  /** cancelled once a cancellation (FEE-16) voided it. */
  status: 'paid' | 'cancelled';
  /** Paise given back by refunds. */
  refunded: number;
}

export interface PaymentPage {
  items: Payment[];
  page: { number: number; size: number; total: number };
  totalAmount: number;
}

export interface PaymentQuery {
  page?: number;
  sort?: string;
  search?: string;
  method?: string;
  from?: string;
  to?: string;
}

/** The query string of the list. Empty filters are not sent. */
export function buildPaymentQuery(q: PaymentQuery): string {
  const p = new URLSearchParams({ page: String(q.page ?? 1), pageSize: String(PAGE_SIZE) });
  if (q.sort) p.set('sort', q.sort);
  if (q.search?.trim()) p.set('q', q.search.trim());
  for (const k of ['method', 'from', 'to'] as const) if (q[k]) p.set(k, q[k]);
  return p.toString();
}

/** Why a date range cannot be sent, or null when it can. */
export function rangeProblem(from: string, to: string): string | null {
  return from && to && to < from ? 'The end date cannot be before the start date.' : null;
}

export class PaymentsError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** The calls the payments screen makes, through the signed-in session. */
export function createPaymentsApi(session: Session) {
  const get = async <T>(path: string): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`);
    } catch {
      throw new PaymentsError(0, 'Cannot reach the server. Check your connection, then try again.');
    }
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { detail?: string; errors?: { message: string }[] };
      throw new PaymentsError(res.status, res.status === 403 ? 'You do not have permission to see payments.' : p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong. Please try again.');
    }
    return (await res.json()) as T;
  };
  return {
    list: (q: PaymentQuery) => get<PaymentPage>(`/payments?${buildPaymentQuery(q)}`),
    get: (id: string) => get<FeeReceipt>(`/payments/${encodeURIComponent(id)}`),
  };
}
