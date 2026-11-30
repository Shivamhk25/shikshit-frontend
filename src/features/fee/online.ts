import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';

/**
 * FEE-02 Registration payments, FEE-06 Payment declarations and FEE-04 Online payments (backend
 * api/openapi/modules/fee-regpayments.yaml, fee-declarations.yaml, fee-gateway.yaml). Money is paise. Posting
 * calls carry an Idempotency-Key that is kept after a lost connection and replaced after any answer.
 */

export const PAGE_SIZE = 25;

export interface RegistrationPayment {
  id: string;
  number: string;
  registrationId: string;
  applicationNumber: string;
  applicantName: string;
  className: string;
  yearName: string;
  amount: number;
  method: string;
  paidOn: string;
  reference: string | null;
  note: string | null;
  collectedBy: string | null;
  status: 'paid' | 'cancelled';
  cancelReason: string | null;
}

export interface Declaration {
  id: string;
  ackNo: string;
  studentName: string;
  registrationCode: string;
  scheduleName: string;
  amount: number;
  paidOn: string;
  method: string;
  reference: string;
  note: string | null;
  status: 'awaiting_review' | 'awaiting_approval' | 'accepted' | 'rejected';
  declaredBy: string | null;
  sentBy?: string | null;
  /** While awaiting_approval: what the approver is asked to do. */
  proposed?: 'accept' | 'reject' | null;
  proposedReason?: string | null;
  decidedBy: string | null;
  decisionNote: string | null;
  receiptNumber: string | null;
  createdAt: string;
}

export interface GatewayPayment {
  id: string;
  ref: string;
  provider: string;
  studentName: string;
  registrationCode: string;
  scheduleName: string;
  amount: number;
  status: 'pending' | 'paid' | 'failed';
  failureReason: string | null;
  reviewNote: string | null;
  paidAt: string | null;
  checkedAt: string | null;
  receiptNumber: string | null;
  initiatedBy: string | null;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  page: { total: number };
  totalAmount?: number;
}

export const METHOD_LABEL: Record<string, string> = { cash: 'Cash', card: 'Card', upi: 'UPI', cheque: 'Cheque', bank_transfer: 'Bank transfer', online: 'Online' };
export const REG_METHODS = ['cash', 'upi', 'card', 'cheque', 'bank_transfer'] as const;
export const DECLARATION_STATUS: Record<Declaration['status'], string> = { awaiting_review: 'Waiting for review', awaiting_approval: 'Waiting for approval', accepted: 'Accepted', rejected: 'Rejected' };
export const GATEWAY_STATUS: Record<GatewayPayment['status'], string> = { pending: 'Pending', paid: 'Paid', failed: 'Failed' };

/** The query string of a list; empty values are left out. */
export function listQuery(o: Record<string, string | number | boolean | undefined>): string {
  const p = new URLSearchParams({ pageSize: String(PAGE_SIZE) });
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '' && v !== false) p.set(k, String(v));
  return p.toString();
}

/** What must be fixed before taking a registration fee, or ''. */
export function regPaymentProblem(registrationId: string, amount: number, method: string, reference: string): string {
  if (!registrationId) return 'Choose the registration.';
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter the amount received.';
  if ((method === 'cheque' || method === 'bank_transfer') && !reference.trim()) return 'Enter the cheque number or bank transfer reference.';
  return '';
}

export class OnlineError extends Error {
  constructor(
    readonly kind: 'offline' | 'refused',
    message: string,
  ) {
    super(message);
  }
}

export function createOnlineApi(session: Session) {
  const call = async <T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new OnlineError('offline', 'Cannot reach the server. Check your connection, then try again: nothing will be recorded twice.');
    }
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { code?: string; detail?: string; errors?: { message: string }[] };
      throw new OnlineError('refused', res.status === 403 ? 'You do not have permission to do this.' : p.code === 'idempotency_key_reused' ? 'This was already sent with different details. Start again.' : p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong. Please try again.');
    }
    return (await res.json()) as T;
  };
  return {
    regPayments: (q: Record<string, string | number | boolean | undefined>) => call<Page<RegistrationPayment>>('GET', `/registration-payments?${listQuery(q)}`),
    takeRegPayment: (key: string, body: { registrationId: string; method: string; amount: number; paidOn: string; reference: string | null; note: string | null }) =>
      call<RegistrationPayment>('POST', '/registration-payments', body, { 'Idempotency-Key': key }),
    cancelRegPayment: (id: string, reason: string) => call<RegistrationPayment>('POST', `/registration-payments/${encodeURIComponent(id)}/cancel`, { reason }),
    registrations: (search: string) => call<{ items: { id: string; applicationNumber: string; firstName: string; lastName: string | null }[] }>('GET', `/student-registrations?page=1&pageSize=20&q=${encodeURIComponent(search)}`).then((r) => r.items),
    declarations: (q: Record<string, string | number | boolean | undefined>) => call<Page<Declaration>>('GET', `/payment-declarations?${listQuery(q)}`),
    accept: (id: string) => call<Declaration>('POST', `/payment-declarations/${encodeURIComponent(id)}/accept`),
    reject: (id: string, reason: string) => call<Declaration>('POST', `/payment-declarations/${encodeURIComponent(id)}/reject`, { reason }),
    gateway: (q: Record<string, string | number | boolean | undefined>) => call<Page<GatewayPayment>>('GET', `/payment-gateway-status?${listQuery(q)}`),
    lookup: (ref: string) => call<GatewayPayment>('GET', `/payment-gateway-status/${encodeURIComponent(ref.trim())}`),
    check: (id: string) => call<GatewayPayment>('POST', `/payment-gateway-status/${encodeURIComponent(id)}/check`),
    settle: (id: string, status: 'paid' | 'failed') => call<GatewayPayment>('POST', `/payment-gateway-status/${encodeURIComponent(id)}/sandbox-settle`, { status }),
  };
}
