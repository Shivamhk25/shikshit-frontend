import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { buildRefundQuery, refundLines, refundProblem, refundStatusLabel, type RefundOptions } from './refunds';

const OPTS: RefundOptions = {
  receiptId: 'p1', number: 'RCT-2026-000001', amount: 350000, refunded: 0, cancelled: false, cancellable: true,
  lines: [
    { feeTypeId: 'dep', name: 'Caution deposit', isRefundable: true, paid: 100000, refunded: 0, refundable: 100000 },
    { feeTypeId: 'tf', name: 'Tuition fee', isRefundable: false, paid: 250000, refunded: 0, refundable: 0 },
  ],
};

describe('refund helpers', () => {
  it('registers the refunds screen', () => {
    expect(registry.payment_refunds).toMatchObject({ permission: 'fee.payment_refunds.view', web: { path: '/payment-refunds' } });
    expect(NAV_ICONS.payment_refunds).toBeDefined();
  });
  it('checks a refund before it is sent', () => {
    expect(refundProblem('refund', OPTS, { dep: 1000 }, 'cash', '', ' ')).toMatch(/reason/);
    expect(refundProblem('refund', OPTS, { dep: 1000 }, 'bank_transfer', '', 'Left')).toMatch(/reference/);
    expect(refundProblem('refund', OPTS, {}, 'cash', '', 'Left')).toMatch(/at least one/);
    expect(refundProblem('refund', OPTS, { dep: 100001 }, 'cash', '', 'Left')).toMatch(/At most/);
    expect(refundProblem('refund', OPTS, { dep: Number.NaN }, 'cash', '', 'Left')).toMatch(/valid amount/);
    expect(refundProblem('refund', OPTS, { dep: 40000 }, 'cash', '', 'Left')).toBe('');
    expect(refundProblem('cancellation', { ...OPTS, cancellable: false }, {}, 'cash', '', 'Left')).toMatch(/cannot be cancelled/);
    expect(refundProblem('cancellation', OPTS, {}, 'cash', '', 'Left')).toBe('');
    expect(refundProblem('refund', { ...OPTS, cancelled: true }, { dep: 1 }, 'cash', '', 'Left')).toMatch(/already cancelled/);
  });
  it('sends only refundable lines with an amount', () => {
    expect(refundLines(OPTS, { dep: 40000, tf: 5000 })).toEqual([{ feeTypeId: 'dep', amount: 40000 }]);
    expect(buildRefundQuery({ kind: 'refund', search: ' RFD ' })).toBe('page=1&pageSize=25&q=RFD&kind=refund');
    expect(buildRefundQuery({ status: 'requested' })).toBe('page=1&pageSize=25&status=requested');
    expect([refundStatusLabel('requested'), refundStatusLabel('cancelled'), refundStatusLabel('odd')]).toEqual(['Waiting for approval', 'Withdrawn', 'odd']);
  });
});

function mount(permissions: string[], postPlan: ('offline' | 'refused' | 'ok')[] = ['ok']) {
  const posts: { key: string | null; body: Record<string, unknown> }[] = [];
  const plan = [...postPlan];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['fee'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'payments', label: 'Payments', order: 54 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/payments')
      return json(200, { items: [{ id: 'p1', number: 'RCT-2026-000001', studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-1', scheduleName: 'Term 1', yearName: '2026-27', method: 'cash', paidOn: '2026-04-05', reference: null, collectedBy: null, amount: 350000, status: 'paid', refunded: 0 }], page: { number: 1, size: 25, total: 1 }, totalAmount: 350000, currency: 'INR' });
    if (p === '/payments/p1') return json(200, { id: 'p1', number: 'RCT-2026-000001', studentName: 'Asha Rao', registrationCode: 'R-1', className: 'Class 5', sectionName: 'A', scheduleName: 'Term 1', yearName: '2026-27', method: 'cash', paidOn: '2026-04-05', reference: null, note: null, collectedBy: null, amount: 350000, lines: [] });
    if (p === '/payments/p1/refund-options') return json(200, OPTS);
    if (p === '/payment-refunds' && init?.method === 'POST') {
      posts.push({ key: new Headers(init.headers).get('Idempotency-Key'), body: JSON.parse(String(init.body)) as Record<string, unknown> });
      const step = plan.shift() ?? 'ok';
      if (step === 'offline') throw new TypeError('Failed to fetch');
      if (step === 'refused') return json(400, { errors: [{ field: 'lines', message: 'At most ₹1,000 of Caution deposit can be refunded.' }] });
      return json(201, { id: 'f1', number: 'RFD-2026-000001', kind: 'refund', amount: 40000, lines: [] });
    }
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/payments']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return posts;
}

async function openForm() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Open receipt RCT-2026-000001' }));
  await screen.findByText('Give money back');
  return user;
}

describe('refund form', () => {
  it('refunds the deposit in paise, reusing the key after a lost connection and taking a new one after a refusal', async () => {
    const posts = mount(['fee.payments.view', 'fee.payment_refunds.create'], ['offline', 'ok', 'refused']);
    const user = await openForm();
    expect(screen.queryByLabelText(/Tuition fee/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Caution deposit/), '400');
    await user.type(screen.getByLabelText('Reason'), 'Left school');
    await user.click(screen.getByRole('button', { name: /Refund ₹400/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/will not be given twice/);
    await user.click(screen.getByRole('button', { name: /Refund ₹400/ }));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[0]!.body).toMatchObject({ receiptId: 'p1', kind: 'refund', method: 'cash', reason: 'Left school', lines: [{ feeTypeId: 'dep', amount: 40000 }] });
    expect(posts[1]!.key).toBe(posts[0]!.key);
    expect(await screen.findByText(/RFD-2026-000001 sent for approval/)).toBeInTheDocument();
    // the sheet closes after success; a second refund starts with a new key and is refused by the server
    await waitFor(() => expect(screen.queryByText('Give money back')).not.toBeInTheDocument());
    const again = await openForm();
    await again.type(screen.getByLabelText(/Caution deposit/), '400');
    await again.type(screen.getByLabelText('Reason'), 'Again');
    await again.click(screen.getByRole('button', { name: /Refund ₹400/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/At most/);
    expect(posts[2]!.key).not.toBe(posts[0]!.key);
    // after a refusal the next attempt is a new refund, with a new key
    await again.click(screen.getByRole('button', { name: /Refund ₹400/ }));
    await waitFor(() => expect(posts).toHaveLength(4));
    expect(posts[3]!.key).not.toBe(posts[2]!.key);
  });
  it('cancels the whole payment without lines', async () => {
    const posts = mount(['fee.payments.view', 'fee.payment_refunds.create']);
    const user = await openForm();
    await user.click(screen.getByLabelText('Cancel the whole payment'));
    await user.type(screen.getByLabelText('Reason'), 'Cheque bounced');
    await user.click(screen.getByRole('button', { name: 'Cancel payment' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]!.body).toMatchObject({ kind: 'cancellation', reason: 'Cheque bounced' });
    expect(posts[0]!.body).not.toHaveProperty('lines');
  });
  it('hides the form without fee.payment_refunds.create', async () => {
    mount(['fee.payments.view']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open receipt RCT-2026-000001' }));
    await screen.findByRole('dialog');
    expect(screen.queryByText('Give money back')).not.toBeInTheDocument();
  });
});

const REFUND = { id: 'f1', number: 'RFD-2026-000001', receiptId: 'p1', receiptNumber: 'RCT-2026-000001', studentName: 'Ravi Kumar', registrationCode: 'R-1', yearName: '2026-27', kind: 'refund', status: 'requested', amount: 40000, refundedOn: '2026-04-20', method: 'cash', reference: null, reason: 'Left school', refundedBy: 'Asha', decidedBy: null, lines: [{ feeTypeId: 'dep', name: 'Caution deposit', amount: 40000 }] };

describe('RefundsPage', () => {
  it('shows each status, filters by it and says no money moves until approved', async () => {
    const calls: string[] = [];
    const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
    const fetchFn = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://x');
      const p = url.pathname.replace('/api/v1', '');
      calls.push(p + url.search);
      if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
      if (p === '/me/access')
        return json(200, {
          user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['fee'] }, permissions: ['fee.payment_refunds.view'], scopes: {}, fieldMasks: {},
          workspace: { home: 'x', navigation: [{ screenId: 'payment_refunds', label: 'Payment refunds', order: 55 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
        });
      if (p === '/payment-refunds') return json(200, { items: [REFUND], page: { number: 1, size: 25, total: 1 }, totalAmount: 0, currency: 'INR' });
      if (p === '/payment-refunds/f1') return json(200, REFUND);
      return json(404, {});
    }) as typeof fetch;
    render(
      <MemoryRouter initialEntries={['/payment-refunds']}>
        <ShellApp session={createWebSession(fetchFn)} />
      </MemoryRouter>,
    );
    const user = userEvent.setup();
    expect(await screen.findByRole('cell', { name: 'Waiting for approval' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Status'), 'requested');
    await waitFor(() => expect(calls.some((c) => c.startsWith('/payment-refunds?') && c.includes('status=requested'))).toBe(true));
    await user.click(screen.getByRole('button', { name: 'Open RFD-2026-000001' }));
    expect(await screen.findByText(/No money moves until another accountant approves it/)).toBeInTheDocument();
  });
});
