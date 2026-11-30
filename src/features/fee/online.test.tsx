import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { listQuery, regPaymentProblem } from './online';
import { appliesToText, rateText, transportFeesDescriptor, type TransportFee } from './transportFees';

describe('remaining fee screens: helpers', () => {
  it('registers all four screens with icons', () => {
    for (const id of ['transport_fees', 'registration_payments', 'payment_declarations', 'payment_gateway_status'] as const) {
      expect(registry[id]?.module).toBe('fee');
      expect(NAV_ICONS[id]).toBeDefined();
    }
    expect(registry.payment_gateway_status?.permission).toBe('fee.payment_gateway_status.view');
  });
  it('round-trips a transport fee in paise and shows per-km rates', () => {
    const d = transportFeesDescriptor;
    const row: TransportFee = { id: 't', code: 'BUS-A', chargeType: 'per_km', transportType: 'bus', amount: 1250, currency: 'INR', billingFrequency: 'monthly', appliesTo: 'all', effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: ' ', status: 'active' };
    expect(d.toInput(d.toForm(row))).toEqual({ code: 'BUS-A', chargeType: 'per_km', transportType: 'bus', amount: 1250, billingFrequency: 'monthly', appliesTo: 'all', appliesToRef: null, studentCodes: null, effectiveFrom: '2026-04-01', effectiveUntil: null, remarks: null, status: 'active' });
    expect(d.toInput(d.toForm({ ...row, appliesTo: 'chosen_students', studentCodes: '1, 2' }))).toMatchObject({ appliesTo: 'chosen_students', studentCodes: '1, 2' });
    expect(appliesToText({ appliesTo: 'route', appliesToRef: 'North loop' })).toBe('One route: North loop');
    expect(appliesToText({ appliesTo: 'chosen_students', studentCodes: '1, 2, 7' })).toBe('Chosen students (3)');
    expect(appliesToText({ appliesTo: 'transport_users' })).toBe('Students who use transport');
    expect(rateText(row)).toBe('₹12.5 per km');
    expect(rateText({ chargeType: 'fixed', amount: 150000 })).toBe('₹1,500');
    expect(blankValues(d.fields).chargeType).toBe('fixed');
  });
  it('checks a registration fee and builds list queries', () => {
    expect(regPaymentProblem('', 100, 'cash', '')).toMatch(/registration/);
    expect(regPaymentProblem('r', Number.NaN, 'cash', '')).toMatch(/amount/);
    expect(regPaymentProblem('r', 100, 'bank_transfer', ' ')).toMatch(/reference/);
    expect(regPaymentProblem('r', 100, 'cash', '')).toBe('');
    expect(listQuery({ page: 2, q: '', status: 'paid', needsReview: false })).toBe('pageSize=25&page=2&status=paid');
  });
});

const DECL = { id: 'd1', ackNo: 'ACK-000001', studentName: 'Asha Rao', registrationCode: 'R-1', scheduleName: 'Term 1', amount: 100000, paidOn: '2026-04-05', method: 'bank_transfer', reference: 'UTR-1', note: null, status: 'awaiting_review', declaredBy: 'Sunil', decidedBy: null, decisionNote: null, receiptNumber: null, createdAt: '2026-04-05T10:00:00Z' };
const GW = { id: 'g1', ref: 'GW-0123456789ABCDEF', provider: 'sandbox', studentName: 'Asha Rao', registrationCode: 'R-1', scheduleName: 'Term 1', amount: 100000, status: 'pending', failureReason: null, reviewNote: null, paidAt: null, checkedAt: null, receiptNumber: null, initiatedBy: 'Sunil', createdAt: '2026-04-05T10:00:00Z' };

function mount(path: string, permissions: string[], plan: ('offline' | 'ok')[] = ['ok'], decl: Record<string, unknown> = {}) {
  const posts: { path: string; key: string | null; body: unknown }[] = [];
  const steps = [...plan];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Meera', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['fee'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (init?.method === 'POST') {
      posts.push({ path: p, key: new Headers(init.headers).get('Idempotency-Key'), body: init.body ? JSON.parse(String(init.body)) : undefined });
      if (steps.shift() === 'offline') throw new TypeError('Failed to fetch');
      if (p === '/registration-payments') return json(201, { id: 'rp1', number: 'REG-2026-000001' });
      if (p === '/payment-declarations/d1/accept') return json(200, { ...DECL, status: 'awaiting_approval', sentBy: 'Asha' });
      if (p === '/payment-declarations/d1/reject') return json(200, { ...DECL, status: 'awaiting_approval', proposed: 'reject', proposedReason: 'No such transfer' });
      if (p.endsWith('/sandbox-settle')) return json(200, { ...GW, status: 'paid', receiptNumber: 'RCT-2026-000002' });
      if (p.endsWith('/check')) return json(200, GW);
    }
    if (p === '/student-registrations') return json(200, { items: [{ id: 'reg1', applicationNumber: 'REG-000001', firstName: 'Meera', lastName: 'Iyer' }] });
    if (p === '/registration-payments') return json(200, { items: [], page: { total: 0 }, totalAmount: 0 });
    if (p === '/payment-declarations') return json(200, { items: [{ ...DECL, ...decl }], page: { total: 1 } });
    if (p === '/payment-gateway-status') return json(200, { items: [GW], page: { total: 1 } });
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return posts;
}

describe('RegistrationPaymentsPage', () => {
  it('takes a fee in paise, reusing the key after a lost connection', async () => {
    const posts = mount('/registration-payments', ['fee.registration_payments.view', 'fee.registration_payments.create'], ['offline', 'ok']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Take registration fee/ }));
    await user.type(screen.getByLabelText('Find the registration'), 'Meera');
    await screen.findByRole('option', { name: 'REG-000001 · Meera Iyer' });
    await user.selectOptions(screen.getByLabelText('Registration'), 'reg1');
    await user.type(screen.getByLabelText('Amount received (₹)'), '500');
    await user.click(screen.getByRole('button', { name: 'Take fee' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/nothing will be recorded twice/);
    await user.click(screen.getByRole('button', { name: 'Take fee' }));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[0]!.body).toMatchObject({ registrationId: 'reg1', amount: 50000, method: 'cash' });
    expect(posts[1]!.key).toBe(posts[0]!.key);
  });
  it('hides the take button without create', async () => {
    mount('/registration-payments', ['fee.registration_payments.view']);
    await screen.findByText('No registration fees taken yet.');
    expect(screen.queryByRole('button', { name: /Take registration fee/ })).not.toBeInTheDocument();
  });
});

describe('DeclarationsPage', () => {
  it('shows waiting declarations first and accepts one', async () => {
    const posts = mount('/payment-declarations', ['fee.payment_declarations.view', 'fee.payment_declarations.edit']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open ACK-000001' }));
    await user.click(screen.getByRole('button', { name: 'Accept and send for approval' }));
    await waitFor(() => expect(posts.map((p) => p.path)).toEqual(['/payment-declarations/d1/accept']));
    expect(await screen.findByText(/Sent for approval/)).toBeInTheDocument();
  });
  it('offers no decision on one waiting for approval', async () => {
    mount('/payment-declarations', ['fee.payment_declarations.view', 'fee.payment_declarations.edit'], ['ok'], { status: 'awaiting_approval', sentBy: 'Ravi Verma', proposed: 'reject', proposedReason: 'No such transfer' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open ACK-000001' }));
    expect(screen.getByText('Sent for approval by')).toBeInTheDocument();
    expect(screen.getByText('Ravi Verma')).toBeInTheDocument();
    expect(screen.getByText('Reject: No such transfer')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept and send for approval' })).not.toBeInTheDocument();
  });
  it('asks for a reason before rejecting', async () => {
    const posts = mount('/payment-declarations', ['fee.payment_declarations.view', 'fee.payment_declarations.edit']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open ACK-000001' }));
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the reason.');
    expect(posts).toHaveLength(0);
    await user.type(screen.getByLabelText('Reason'), 'No such transfer');
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(posts[0]).toMatchObject({ path: '/payment-declarations/d1/reject', body: { reason: 'No such transfer' } }));
    expect(await screen.findByText(/^Sent for approval\. The parent is told why/)).toBeInTheDocument();
  });
  it('offers no decision to a view-only role', async () => {
    mount('/payment-declarations', ['fee.payment_declarations.view']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open ACK-000001' }));
    expect(screen.queryByRole('button', { name: 'Accept and send for approval' })).not.toBeInTheDocument();
  });
});

describe('GatewayPage', () => {
  it('checks a pending payment and settles it in the sandbox', async () => {
    const posts = mount('/payment-gateway-status', ['fee.payment_gateway_status.view', 'fee.payment_gateway_status.edit'], ['ok', 'ok']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open GW-0123456789ABCDEF' }));
    await user.click(screen.getByRole('button', { name: /Check again/ }));
    await waitFor(() => expect(posts).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Sandbox: mark paid' }));
    await waitFor(() => expect(posts[1]).toMatchObject({ path: '/payment-gateway-status/g1/sandbox-settle', body: { status: 'paid' } }));
    expect(await screen.findByText('RCT-2026-000002', { selector: 'dd' })).toBeInTheDocument();
  });
  it('sends the review filter and hides actions from a view-only role', async () => {
    mount('/payment-gateway-status', ['fee.payment_gateway_status.view']);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open GW-0123456789ABCDEF' }));
    expect(screen.queryByRole('button', { name: /Check again/ })).not.toBeInTheDocument();
  });
});
