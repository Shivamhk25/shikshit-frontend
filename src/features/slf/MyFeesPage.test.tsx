import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { formatPaise } from '../fee/money';
import type { MyChild } from './myChild';
import { browser, todayInIndia, type MyDeclaration, type MyFeeDue, type MyPayment } from './myFees';

const kids: MyChild[] = [
  { studentId: 's1', name: 'Kabir Mehta', registrationCode: 'STU-000101', relation: 'mother' },
  { studentId: 's2', name: 'Meera Mehta', registrationCode: 'STU-000102', relation: 'mother' },
];
const today = todayInIndia();
const shift = (days: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dues: MyFeeDue[] = [
  { scheduleId: 'sc1', scheduleName: 'Term 1 fees', dueDate: shift(-20), yearName: '2026-27', totalDue: 1250000 },
  { scheduleId: 'sc2', scheduleName: 'Term 2 fees', dueDate: shift(30), yearName: '2026-27', totalDue: 800000 },
];
const payments: MyPayment[] = [
  { id: 'p1', ref: 'GW-00AA11BB22CC33DD', studentId: 's1', studentName: 'Kabir Mehta', scheduleName: 'Admission fees', amount: 500000, status: 'paid', checkoutUrl: null, failureReason: null, paidAt: '2026-11-02T06:00:00Z', receiptId: 'r1', receiptNumber: 'RCP-000041', createdAt: '2026-11-02T05:58:00Z' },
  { id: 'p2', ref: 'GW-99', studentId: 's2', studentName: 'Meera Mehta', scheduleName: 'Meera only', amount: 100, status: 'paid', checkoutUrl: null, failureReason: null, paidAt: null, receiptId: null, receiptNumber: null, createdAt: '2026-11-03T05:58:00Z' },
];
const declarations: MyDeclaration[] = [
  { id: 'd1', ackNo: 'ACK-000007', studentId: 's1', studentName: 'Kabir Mehta', scheduleName: 'Transport', amount: 200000, paidOn: '2026-11-05', method: 'upi', reference: 'UTR123', status: 'rejected', decisionNote: 'We could not find this transfer.', receiptId: null, receiptNumber: null, createdAt: '2026-11-05T09:00:00Z' },
];

type Opts = {
  modules?: string[];
  user?: Record<string, unknown>;
  dues?: MyFeeDue[] | number;
  payments?: number;
  emptyHistory?: boolean;
  receipt?: number;
  pay?: { checkoutUrl: string | null };
};

type Call = { method: string; path: string; headers: Headers; body: unknown };

function mount(o: Opts = {}) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: p + url.search, headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u9', name: 'Priya Mehta', tier: 'tenant', ...o.user }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: o.modules ?? ['stu', 'att', 'fee'] }, permissions: [], scopes: {}, fieldMasks: {},
        workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/me/children') return json(200, { items: kids });
    if (p === '/me/fee-dues') return typeof o.dues === 'number' ? json(o.dues) : json(200, { currency: 'INR', items: o.dues ?? dues });
    if (p === '/me/fee-payments' && method === 'POST') return json(201, { ...payments[0], id: 'p9', ref: 'GW-NEW', status: 'pending', receiptId: null, receiptNumber: null, checkoutUrl: o.pay?.checkoutUrl ?? null });
    if (p === '/me/fee-payments') return o.payments ? json(o.payments) : json(200, { items: o.emptyHistory ? [] : payments });
    if (p === '/me/fee-declarations' && method === 'POST') return json(201, { ...declarations[0], id: 'd9', ackNo: 'ACK-000099', status: 'awaiting_review' });
    if (p === '/me/fee-declarations') return json(200, { items: o.emptyHistory ? [] : declarations });
    if (p.startsWith('/me/fee-receipts/')) return o.receipt ? json(o.receipt) : new Response('%PDF-1.7', { status: 200, headers: { 'Content-Type': 'application/pdf' } });
    return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/my-fees']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SLF-07 My fees page', () => {
  it('lists what the selected child owes with the overdue fee marked, and the Fees menu item', async () => {
    const calls = mount();
    const owed = await screen.findByRole('region', { name: 'What is owed' });
    const rows = within(owed).getAllByRole('listitem');
    expect(within(rows[0]).getByText('Term 1 fees')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Overdue')).toBeInTheDocument();
    expect(within(rows[0]).getByText(/^Was due on/)).toBeInTheDocument();
    expect(within(rows[1]).queryByText('Overdue')).not.toBeInTheDocument();
    expect(within(owed).getByText(formatPaise(2050000))).toBeInTheDocument();
    expect(within(owed).getAllByText(formatPaise(1250000)).length).toBe(2);
    expect(calls.map((c) => c.path)).toContain('/me/fee-dues?studentId=s1');
    expect(screen.getAllByRole('link', { name: /Fees/ }).some((a) => a.getAttribute('href') === '/my-fees')).toBe(true);
  });

  it('shows only the selected child in the history, with statuses and the reason a declaration was not accepted', async () => {
    mount();
    const history = await screen.findByRole('region', { name: 'Payments and receipts' });
    expect(within(history).getByText('Paid online: Admission fees')).toBeInTheDocument();
    expect(within(history).getByText('Not accepted')).toBeInTheDocument();
    expect(within(history).getByText('We could not find this transfer.')).toBeInTheDocument();
    expect(within(history).queryByText(/Meera only/)).not.toBeInTheDocument();
    expect(within(history).getAllByRole('button', { name: /Receipt/ })).toHaveLength(1);
  });

  it('downloads the receipt with the sign-in header and names the file after the receipt number', async () => {
    const created = vi.fn(() => 'blob:receipt');
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() });
    let saved = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved = this.download;
    });
    const calls = mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Receipt RCP-000041' }));
    await waitFor(() => expect(saved).toBe('receipt-RCP-000041.pdf'));
    const call = calls.find((c) => c.path === '/me/fee-receipts/r1/receipt.pdf');
    expect(call?.headers.get('Authorization')).toBe('Bearer a1');
    expect(created).toHaveBeenCalledOnce();
  });

  it('says plainly when the school has not turned receipts on', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    mount({ receipt: 403 });
    await userEvent.click(await screen.findByRole('button', { name: 'Receipt RCP-000041' }));
    expect(await screen.findByText('Your school has not turned receipts on for parents.')).toBeInTheDocument();
  });

  it('starts an online payment with an idempotency key and sends the parent to the payment page', async () => {
    const open = vi.spyOn(browser, 'open').mockImplementation(() => {});
    const calls = mount({ pay: { checkoutUrl: 'https://pay.example/checkout/GW-NEW' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Pay online: Term 2 fees' }));
    const sheet = await screen.findByRole('dialog');
    const amount = within(sheet).getByLabelText('Amount in rupees');
    expect(amount).toHaveValue('8000');
    await userEvent.clear(amount);
    await userEvent.type(amount, '9000');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Continue to payment' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('This is more than is owed.');
    await userEvent.clear(amount);
    await userEvent.type(amount, '5000');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Continue to payment' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://pay.example/checkout/GW-NEW'));
    const post = calls.find((c) => c.method === 'POST' && c.path === '/me/fee-payments');
    expect(post?.body).toEqual({ studentId: 's1', scheduleId: 'sc2', amount: 500000 });
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy();
  });

  it('sends a declaration of a payment made outside the counter and reloads the lists', async () => {
    const calls = mount();
    await userEvent.click(await screen.findByRole('button', { name: 'I already paid: Term 1 fees' }));
    const sheet = await screen.findByRole('dialog', { name: 'Tell the school you paid' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Paid by'), 'cheque');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send to the school' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Enter the transaction id or cheque number.');
    await userEvent.type(within(sheet).getByLabelText('Cheque number'), ' 004512 ');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send to the school' }));
    expect((await screen.findAllByText('Sent as ACK-000099. The school will check it and tell you.')).length).toBeGreaterThan(0);
    const post = calls.find((c) => c.method === 'POST' && c.path === '/me/fee-declarations');
    expect(post?.body).toEqual({ studentId: 's1', scheduleId: 'sc1', amount: 1250000, paidOn: today, method: 'cheque', reference: '004512', note: null });
    await waitFor(() => expect(calls.filter((c) => c.path === '/me/fee-dues?studentId=s1').length).toBe(2));
  });

  it('follows the child switcher', async () => {
    const calls = mount();
    await screen.findByRole('region', { name: 'What is owed' });
    await userEvent.selectOptions(screen.getByLabelText('Child'), 's2');
    await waitFor(() => expect(calls.map((c) => c.path)).toContain('/me/fee-dues?studentId=s2'));
    expect(await screen.findByText('Paid online: Meera only')).toBeInTheDocument();
  });

  it('says when nothing is owed and when there are no payments', async () => {
    mount({ dues: [], emptyHistory: true });
    expect(await screen.findByText('Nothing is owed for Kabir Mehta.')).toBeInTheDocument();
    expect(await screen.findByText('No payments yet.')).toBeInTheDocument();
  });

  it('shows the turned-off state on a 403, without Try again', async () => {
    mount({ dues: 403 });
    expect(await screen.findByText('Your school has not turned this on for parents.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Payments and receipts' })).not.toBeInTheDocument();
  });

  it('offers Try again when the dues fail and when the history fails', async () => {
    mount({ dues: 500, payments: 500 });
    expect(await screen.findByText('We could not load what is owed.')).toBeInTheDocument();
    expect(await screen.findByText('We could not load your payments.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(2);
  });

  it('shows a 404 as not available', async () => {
    mount({ dues: 404 });
    expect(await screen.findByText('Fees are not available.')).toBeInTheDocument();
  });

  it('hides the Fees menu item when the Fees module is off', async () => {
    mount({ modules: ['stu', 'att'] });
    await screen.findAllByRole('link', { name: /Attendance/ });
    expect(screen.queryAllByRole('link', { name: /Fees/ }).filter((a) => a.getAttribute('href') === '/my-fees')).toHaveLength(0);
  });

  it('tells a student account that fees are with the parents and asks for nothing', async () => {
    const calls = mount({ user: { personType: 'student', studentId: 'me1' } });
    expect(await screen.findByText('Fees are with your parents.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/me/fee'))).toBe(false);
  });
});
