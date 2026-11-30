import { describe, expect, it } from 'vitest';
import { withParentScreens } from './myChild';
import {
  MyFeesError, RECEIPT_TURNED_OFF, checkoutTarget, createMyFeesApi, declareProblem, historyFor, isOverdue, keyAfter, payProblem, receiptFileName, sortDues, toPaise, todayInIndia, totals,
  type MyDeclaration, type MyFeeDue, type MyPayment,
} from './myFees';

const due = (o: Partial<MyFeeDue>): MyFeeDue => ({ scheduleId: 'sc', scheduleName: 'Term', dueDate: '2026-11-10', yearName: '2026-27', totalDue: 1000, ...o });
const payment = (o: Partial<MyPayment>): MyPayment => ({
  id: 'p', ref: 'GW-1', studentId: 's1', studentName: 'Kabir', scheduleName: 'Term 1', amount: 500, status: 'paid', checkoutUrl: null, failureReason: null, paidAt: null, receiptId: null, receiptNumber: null, createdAt: '2026-11-01T10:00:00Z', ...o,
});
const declaration = (o: Partial<MyDeclaration>): MyDeclaration => ({
  id: 'd', ackNo: 'ACK-000001', studentId: 's1', studentName: 'Kabir', scheduleName: 'Term 1', amount: 700, paidOn: '2026-11-02', method: 'upi', reference: 'UTR1', status: 'awaiting_review', decisionNote: null, receiptId: null, receiptNumber: null, createdAt: '2026-11-02T10:00:00Z', ...o,
});

describe('SLF-07 dues rules', () => {
  const today = '2026-11-20';
  it('is overdue only after the due date and while something is owed', () => {
    expect(isOverdue(due({ dueDate: '2026-11-19' }), today)).toBe(true);
    expect(isOverdue(due({ dueDate: '2026-11-20' }), today)).toBe(false);
    expect(isOverdue(due({ dueDate: '2026-11-19', totalDue: 0 }), today)).toBe(false);
  });

  it('adds what is owed and what is overdue', () => {
    const t = totals([due({ totalDue: 1000, dueDate: '2026-10-01' }), due({ totalDue: 250, dueDate: '2026-12-01' }), due({ totalDue: 0, dueDate: '2026-09-01' })], today);
    expect(t).toEqual({ owed: 1250, overdue: 1000, overdueCount: 1 });
  });

  it('puts overdue first, then what is owed by due date, then what is paid up', () => {
    const list = [
      due({ scheduleId: 'paid', totalDue: 0, dueDate: '2026-01-01' }),
      due({ scheduleId: 'later', dueDate: '2027-01-01' }),
      due({ scheduleId: 'soon', dueDate: '2026-12-01' }),
      due({ scheduleId: 'late2', dueDate: '2026-11-01' }),
      due({ scheduleId: 'late1', dueDate: '2026-10-01' }),
    ];
    expect(sortDues(list, today).map((d) => d.scheduleId)).toEqual(['late1', 'late2', 'soon', 'later', 'paid']);
  });

  it('checks the amount, the day and the reference', () => {
    expect(payProblem(Number.NaN, 1000)).toBe('Enter the amount to pay.');
    expect(payProblem(0, 1000)).toBe('Enter the amount to pay.');
    expect(payProblem(1001, 1000)).toBe('This is more than is owed.');
    expect(payProblem(1000, 1000)).toBe('');
    expect(declareProblem(0, 1000, today, 'x', today)).toBe('Enter the amount you paid.');
    expect(declareProblem(2000, 1000, today, 'x', today)).toBe('This is more than is owed.');
    expect(declareProblem(500, 1000, '', 'x', today)).toBe('Enter the day you paid.');
    expect(declareProblem(500, 1000, '2026-11-21', 'x', today)).toBe('The day you paid cannot be in the future.');
    expect(declareProblem(500, 1000, today, '  ', today)).toBe('Enter the transaction id or cheque number.');
    expect(declareProblem(500, 1000, today, 'UTR1', today)).toBe('');
    expect(toPaise('1250.5')).toBe(125050);
    expect(toPaise('')).toBeNaN();
  });

  it('uses the India date', () => {
    expect(todayInIndia(new Date('2026-11-20T19:00:00Z'))).toBe('2026-11-21');
  });
});

describe('SLF-07 history and receipts', () => {
  it('lists only the selected child, newest first, with parent-facing statuses and the reason for a refusal', () => {
    const rows = historyFor(
      's1',
      [payment({ id: 'p1', createdAt: '2026-11-01T10:00:00Z', receiptId: 'r1', receiptNumber: 'RCP-1' }), payment({ id: 'p2', studentId: 's2' }), payment({ id: 'p3', status: 'failed', failureReason: 'Card declined', createdAt: '2026-11-05T10:00:00Z' })],
      [declaration({ id: 'd1', status: 'awaiting_approval', createdAt: '2026-11-03T10:00:00Z' }), declaration({ id: 'd2', status: 'rejected', decisionNote: 'Not received', createdAt: '2026-10-01T10:00:00Z' })],
    );
    expect(rows.map((r) => r.key)).toEqual(['p-p3', 'd-d1', 'p-p1', 'd-d2']);
    expect(rows[0]).toMatchObject({ status: { label: 'Failed', tone: 'danger' }, note: 'Card declined' });
    expect(rows[1].status.label).toBe('Waiting for the school');
    expect(rows[2]).toMatchObject({ receiptId: 'r1', receiptNumber: 'RCP-1', note: null });
    expect(rows[3]).toMatchObject({ status: { label: 'Not accepted' }, note: 'Not received', on: '2026-11-02' });
  });

  it('names the file after the receipt number', () => {
    expect(receiptFileName('attachment; filename="receipt-X.pdf"', 'RCP-000012', 'r1')).toBe('receipt-RCP-000012.pdf');
    expect(receiptFileName('attachment; filename="receipt-RCP-9.pdf"', null, 'r1')).toBe('receipt-RCP-9.pdf');
    expect(receiptFileName(null, null, 'r1')).toBe('receipt-r1.pdf');
  });

  it('only leaves for a web address', () => {
    expect(checkoutTarget('https://pay.example/c/1')).toBe('https://pay.example/c/1');
    expect(checkoutTarget('javascript:alert(1)')).toBeNull();
    expect(checkoutTarget(null)).toBeNull();
  });

  it('keeps the key only after a lost connection', () => {
    expect(keyAfter('offline', 'k1')).toBe('k1');
    expect(keyAfter('answered', 'k1')).not.toBe('k1');
  });
});

function api(handler: (path: string, init: RequestInit | undefined) => Response) {
  const calls: { path: string; init?: RequestInit }[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace('/api/v1', '');
    calls.push({ path, init });
    return handler(path, init);
  }) as typeof fetch;
  return { api: createMyFeesApi({ fetch: fetchFn }), calls };
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('SLF-07 API', () => {
  it('downloads the receipt PDF from the parent endpoint', async () => {
    const { api: a, calls } = api(() => new Response('%PDF-1.7', { status: 200, headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="receipt-RCP-7.pdf"' } }));
    const r = await a.receiptPdf('r 1', 'RCP-7');
    expect(calls[0].path).toBe('/me/fee-receipts/r%201/receipt.pdf');
    expect(r.fileName).toBe('receipt-RCP-7.pdf');
    expect(await r.blob.text()).toBe('%PDF-1.7');
  });

  it('says plainly why a receipt cannot be downloaded', async () => {
    for (const [status, text] of [
      [403, RECEIPT_TURNED_OFF],
      [404, 'This receipt is not available. Ask the school office for a copy.'],
      [422, 'The PDF cannot show some of the text on this receipt. Ask the school office for a printed copy.'],
      [500, 'The receipt could not be downloaded. Please try again.'],
    ] as const) {
      const { api: a } = api(() => json(status, { code: 'x' }));
      const e = await a.receiptPdf('r1', null).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(MyFeesError);
      expect((e as MyFeesError).status).toBe(status);
      expect((e as MyFeesError).message).toBe(text);
    }
  });

  it('starts a payment with the idempotency key and turns a 403 on the dues into a turned-off error', async () => {
    const { api: a, calls } = api((path) => (path.startsWith('/me/fee-dues') ? json(403, {}) : json(201, payment({}))));
    await a.pay('key-1', { studentId: 's1', scheduleId: 'sc', amount: 500 });
    expect((calls[0].init?.headers as Record<string, string>)['Idempotency-Key']).toBe('key-1');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ studentId: 's1', scheduleId: 'sc', amount: 500 });
    const e = (await a.dues('s1').catch((x: unknown) => x)) as MyFeesError;
    expect(e.status).toBe(403);
    expect(calls[1].path).toBe('/me/fee-dues?studentId=s1');
  });

  it('shows the server message for a refused declaration and marks a lost connection as status 0', async () => {
    const { api: a } = api(() => json(400, { code: 'validation_failed', errors: [{ field: 'scheduleId', message: 'A declaration for this fee schedule is already waiting for the school to check it.' }] }));
    const e = (await a.declare({ studentId: 's1', scheduleId: 'sc', amount: 1, paidOn: '2026-11-01', method: 'upi', reference: 'x', note: null }).catch((x: unknown) => x)) as MyFeesError;
    expect(e.message).toMatch(/already waiting/);
    expect(e.fields.scheduleId).toMatch(/already waiting/);
    const off = createMyFeesApi({ fetch: () => Promise.reject(new TypeError('net')) });
    expect(((await off.payments().catch((x: unknown) => x)) as MyFeesError).status).toBe(0);
  });
});

describe('SLF-07 menu', () => {
  const nav = [{ screenId: 'home', label: 'Home', target: '/', children: [] }];
  it('adds Fees for parents only when the Fees module is on, never for students', () => {
    expect(withParentScreens(nav, 'parent')[1].children.map((n) => n.screenId)).not.toContain('my_fees');
    const on = withParentScreens(nav, 'parent', { fees: true })[1].children;
    expect(on.map((n) => [n.label, n.target])).toContainEqual(['Fees', '/my-fees']);
    expect(withParentScreens(nav, 'student', { fees: true })[1].children.map((n) => n.screenId)).not.toContain('my_fees');
  });
});
