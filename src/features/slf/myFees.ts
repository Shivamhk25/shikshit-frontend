import type { Session } from '@shikshit/shared/session';
import { API_BASE } from '../../shell/web-session';
import { MY_CHILD_FEES_PATH, MyChildError } from './myChild';

/**
 * SLF-07 "My fees" for a parent (backend fee-declarations.yaml, fee-gateway.yaml and slf-receipts.yaml, the /me/...
 * operations): what the selected child owes per fee schedule, paying online through the gateway, telling the school
 * about a payment made another way, and the receipts of what was paid. Money is integer paise (INR).
 */

export const MY_FEES_PATH = MY_CHILD_FEES_PATH;

export interface MyFeeDue {
  scheduleId: string;
  scheduleName: string;
  dueDate: string;
  yearName: string;
  /** Paise owed today, late fees included. */
  totalDue: number;
}

export type DeclareMethod = 'bank_transfer' | 'upi' | 'cheque';

export const DECLARE_METHODS: { value: DeclareMethod; label: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
];

export interface MyDeclaration {
  id: string;
  ackNo: string;
  studentId: string;
  studentName: string;
  scheduleName: string;
  amount: number;
  paidOn: string;
  method: DeclareMethod;
  reference: string;
  status: 'awaiting_review' | 'awaiting_approval' | 'accepted' | 'rejected';
  decisionNote: string | null;
  receiptId: string | null;
  receiptNumber: string | null;
  createdAt: string;
}

export interface MyPayment {
  id: string;
  ref: string;
  studentId: string;
  studentName: string;
  scheduleName: string;
  amount: number;
  status: 'pending' | 'paid' | 'failed';
  checkoutUrl: string | null;
  failureReason: string | null;
  paidAt: string | null;
  receiptId: string | null;
  receiptNumber: string | null;
  createdAt: string;
}

export interface DeclareInput {
  studentId: string;
  scheduleId: string;
  amount: number;
  paidOn: string;
  method: DeclareMethod;
  reference: string;
  note: string | null;
}

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/** Parents never see the staff's second step, so both waiting states read the same. */
export const DECLARATION_STATUS: Record<MyDeclaration['status'], { label: string; tone: Tone }> = {
  awaiting_review: { label: 'Waiting for the school', tone: 'info' },
  awaiting_approval: { label: 'Waiting for the school', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'success' },
  rejected: { label: 'Not accepted', tone: 'warning' },
};

export const PAYMENT_STATUS: Record<MyPayment['status'], { label: string; tone: Tone }> = {
  pending: { label: 'Not finished', tone: 'info' },
  paid: { label: 'Paid', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
};

/** One line of the history: an online payment or a declaration, newest first. */
export interface HistoryRow {
  key: string;
  kind: 'payment' | 'declaration';
  /** GW-… or ACK-… */
  code: string;
  scheduleName: string;
  amount: number;
  /** When it happened: the day paid for a declaration, otherwise when the payment was started. */
  on: string;
  status: { label: string; tone: Tone };
  /** Why it failed or was not accepted. */
  note: string | null;
  receiptId: string | null;
  receiptNumber: string | null;
  sortKey: string;
}

/** The selected child's payments and declarations as one list, newest first. */
export function historyFor(studentId: string, payments: readonly MyPayment[], declarations: readonly MyDeclaration[]): HistoryRow[] {
  const rows: HistoryRow[] = [
    ...payments
      .filter((p) => p.studentId === studentId)
      .map<HistoryRow>((p) => ({
        key: `p-${p.id}`,
        kind: 'payment',
        code: p.ref,
        scheduleName: p.scheduleName,
        amount: p.amount,
        on: (p.paidAt ?? p.createdAt).slice(0, 10),
        status: PAYMENT_STATUS[p.status],
        note: p.status === 'failed' ? p.failureReason : null,
        receiptId: p.receiptId,
        receiptNumber: p.receiptNumber,
        sortKey: p.createdAt,
      })),
    ...declarations
      .filter((d) => d.studentId === studentId)
      .map<HistoryRow>((d) => ({
        key: `d-${d.id}`,
        kind: 'declaration',
        code: d.ackNo,
        scheduleName: d.scheduleName,
        amount: d.amount,
        on: d.paidOn,
        status: DECLARATION_STATUS[d.status],
        note: d.status === 'rejected' ? d.decisionNote : null,
        receiptId: d.receiptId,
        receiptNumber: d.receiptNumber,
        sortKey: d.createdAt,
      })),
  ];
  return rows.sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0));
}

/** Today in India as YYYY-MM-DD: due dates and the payment day are India dates. */
export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

/** A schedule is overdue once its due date has passed and something is still owed. */
export function isOverdue(d: MyFeeDue, today: string): boolean {
  return d.totalDue > 0 && d.dueDate < today;
}

/** What is owed today and how much of it is overdue (paise). */
export function totals(dues: readonly MyFeeDue[], today: string): { owed: number; overdue: number; overdueCount: number } {
  let owed = 0;
  let overdue = 0;
  let overdueCount = 0;
  for (const d of dues) {
    owed += Math.max(0, d.totalDue);
    if (isOverdue(d, today)) {
      overdue += d.totalDue;
      overdueCount += 1;
    }
  }
  return { owed, overdue, overdueCount };
}

/** Overdue first (oldest due date first), then the rest by due date, then the schedules already paid. */
export function sortDues(dues: readonly MyFeeDue[], today: string): MyFeeDue[] {
  const rank = (d: MyFeeDue) => (isOverdue(d, today) ? 0 : d.totalDue > 0 ? 1 : 2);
  return [...dues].sort((a, b) => rank(a) - rank(b) || a.dueDate.localeCompare(b.dueDate) || a.scheduleName.localeCompare(b.scheduleName));
}

/** "1250.5" rupees to 125050 paise; NaN when it is not a number. */
export function toPaise(v: string): number {
  const t = v.trim();
  const n = Number(t);
  return t === '' || !Number.isFinite(n) ? Number.NaN : Math.round(n * 100);
}

/** What must be fixed before paying online, or ''. amount is paise. */
export function payProblem(amount: number, due: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter the amount to pay.';
  if (amount > due) return 'This is more than is owed.';
  return '';
}

/** What must be fixed before telling the school about a payment, or ''. amount is paise. */
export function declareProblem(amount: number, due: number, paidOn: string, reference: string, today: string): string {
  const p = payProblem(amount, due);
  if (p) return p === 'Enter the amount to pay.' ? 'Enter the amount you paid.' : p;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return 'Enter the day you paid.';
  if (paidOn > today) return 'The day you paid cannot be in the future.';
  if (!reference.trim()) return 'Enter the transaction id or cheque number.';
  return '';
}

/** A new key for one payment attempt; reused only after a lost connection so a retry is never charged twice. */
export function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** After a lost answer the same key is sent again; after any answer a fresh one is used. */
export function keyAfter(outcome: 'answered' | 'offline', key: string): string {
  return outcome === 'offline' ? key : newKey();
}

/** The gateway page to send the parent to, only when it is a web address (never a javascript: or data: link). */
export function checkoutTarget(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url, window.location.href);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Leaving for the gateway; one object so tests can stand in for the browser. */
export const browser = {
  open(url: string) {
    window.location.assign(url);
  },
};

export const RECEIPT_TURNED_OFF = 'Your school has not turned receipts on for parents.';

/**
 * A failed fee call. `status` 0 means the server could not be reached; 403 means the school has not turned parent fees
 * on (A-35), shown as "turned off" with no retry; 404 means the child is not linked or the Fees module is off.
 */
export class MyFeesError extends MyChildError {
  constructor(
    message: string,
    status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message, status);
  }
}

type ProblemBody = { code?: string; detail?: string; errors?: { field: string; message: string }[] } | null;

function messageFor(status: number, body: ProblemBody): string {
  if (status === 403) return 'Your school has not turned this on for parents.';
  if (status === 404) return 'This child is not linked to your account.';
  if (body?.code === 'idempotency_key_reused') return 'This payment was already started with different details. Start again.';
  return body?.errors?.[0]?.message ?? body?.detail ?? 'Something went wrong. Please try again.';
}

/** receipt-<number>.pdf; without a number, the server's Content-Disposition name, else the receipt id. */
export function receiptFileName(disposition: string | null, number: string | null, receiptId: string): string {
  if (number) return `receipt-${number}.pdf`;
  const m = disposition ? /filename="?([^";]+)"?/i.exec(disposition) : null;
  return m?.[1] ?? `receipt-${receiptId}.pdf`;
}

export function createMyFeesApi(session: Pick<Session, 'fetch'>) {
  const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> => {
    let res: Response;
    try {
      res = await session.fetch(`${API_BASE}${path}`, {
        method,
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new MyFeesError('Cannot reach the school. Check your connection, then try again: you will not be charged twice.', 0);
    }
    if (!res.ok) {
      const b = (await res.json().catch(() => null)) as ProblemBody;
      const fields: Record<string, string> = {};
      for (const e of b?.errors ?? []) fields[e.field] ??= e.message;
      throw new MyFeesError(messageFor(res.status, b), res.status, fields);
    }
    return res;
  };
  const call = async <T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> => (await (await send(method, path, body, headers)).json()) as T;

  return {
    dues: (studentId: string) => call<{ items: MyFeeDue[]; currency: string }>('GET', `/me/fee-dues?${new URLSearchParams({ studentId }).toString()}`).then((r) => r.items),
    payments: () => call<{ items: MyPayment[] }>('GET', '/me/fee-payments').then((r) => r.items),
    declarations: () => call<{ items: MyDeclaration[] }>('GET', '/me/fee-declarations').then((r) => r.items),
    /** Starts an online payment; send the same key again after a lost connection so only one is started. */
    pay: (key: string, b: { studentId: string; scheduleId: string; amount: number }) => call<MyPayment>('POST', '/me/fee-payments', b, { 'Idempotency-Key': key }),
    declare: (b: DeclareInput) => call<MyDeclaration>('POST', '/me/fee-declarations', b),
    /**
     * The receipt PDF, fetched with the sign-in header (getMyFeeReceiptPdf).
     * TODO(SLF-07): switch to the generated operation type once slf-receipts.yaml is merged into the contract.
     */
    receiptPdf: async (receiptId: string, receiptNumber: string | null): Promise<{ blob: Blob; fileName: string }> => {
      let res: Response;
      try {
        res = await send('GET', `/me/fee-receipts/${encodeURIComponent(receiptId)}/receipt.pdf`);
      } catch (e) {
        if (!(e instanceof MyFeesError)) throw e;
        const message =
          e.status === 403
            ? RECEIPT_TURNED_OFF
            : e.status === 404
              ? 'This receipt is not available. Ask the school office for a copy.'
              : e.status === 422
                ? 'The PDF cannot show some of the text on this receipt. Ask the school office for a printed copy.'
                : e.status === 0
                  ? e.message
                  : 'The receipt could not be downloaded. Please try again.';
        throw new MyFeesError(message, e.status);
      }
      return { blob: await res.blob(), fileName: receiptFileName(res.headers.get('Content-Disposition'), receiptNumber, receiptId) };
    },
  };
}

export type MyFeesApi = ReturnType<typeof createMyFeesApi>;
