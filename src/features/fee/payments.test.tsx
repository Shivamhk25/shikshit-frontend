import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { electableTypes, studentFeeElectionsDescriptor, type StudentFeeElection } from './elections';
import { buildPaymentQuery, rangeProblem } from './payments';

const TYPES = [
  { id: 'bus', code: 'BUS', name: 'Bus fee', status: 'active', applicability: 'optional' },
  { id: 'club', code: 'CLB', name: 'Club fee', status: 'inactive', applicability: 'optional' },
  { id: 'tf', code: 'TF', name: 'Tuition fee', status: 'active', applicability: 'all' },
];

describe('fee elections and payments helpers', () => {
  it('registers both screens', () => {
    expect(registry.student_fee_elections).toMatchObject({ permission: 'fee.student_fee_elections.view', parity: 'Companion', web: { path: '/student-fee-elections' } });
    expect(registry.payments).toMatchObject({ permission: 'fee.payments.view', web: { path: '/payments' } });
    expect(NAV_ICONS.student_fee_elections).toBeDefined();
    expect(NAV_ICONS.payments).toBeDefined();
  });
  it('offers only optional fee types, marking inactive ones', () => {
    expect(electableTypes(TYPES).map((t) => t.id)).toEqual(['bus', 'club']);
    const d = studentFeeElectionsDescriptor(TYPES);
    expect(d.fields.find((f) => f.key === 'feeTypeId')?.options).toEqual([
      { value: 'bus', label: 'BUS — Bus fee' },
      { value: 'club', label: 'CLB — Club fee (inactive)' },
    ]);
    expect(studentFeeElectionsDescriptor([TYPES[2]!]).fields.find((f) => f.key === 'feeTypeId')?.hint).toMatch(/No optional fee types/);
  });
  it('round-trips an election and defaults a new one to active today', () => {
    const d = studentFeeElectionsDescriptor(TYPES);
    const row: StudentFeeElection = { id: 'e', studentId: 's', registrationCode: 'R-1', studentName: 'Asha', feeTypeId: 'bus', feeTypeCode: 'BUS', feeTypeName: 'Bus fee', yearId: 'y', yearName: '2026-27', electedOn: '2026-04-02', note: ' ', status: 'inactive' };
    expect(d.toInput(d.toForm(row))).toEqual({ studentId: 's', feeTypeId: 'bus', yearId: 'y', scheduleId: null, electedOn: '2026-04-02', note: null, status: 'inactive' });
    expect(d.fields.some((f) => f.key === 'scheduleId')).toBe(false);
    // per fee schedule: the schedule is asked for, shown and sent
    const ps = studentFeeElectionsDescriptor(TYPES, 'schedule');
    expect(ps.fields.find((f) => f.key === 'scheduleId')).toMatchObject({ required: true, remote: { endpoint: '/fee-schedules' } });
    expect(ps.columns.map((c) => c.label)).toContain('Fee schedule');
    expect(ps.toInput(ps.toForm({ ...row, scheduleId: 'sc1', scheduleName: 'Term 1' }))).toMatchObject({ scheduleId: 'sc1' });
    expect(d.toInput(d.toForm({ ...row, scheduleId: 'sc1' }))).toMatchObject({ scheduleId: null });
    const blank = blankValues(d.fields);
    expect(blank.status).toBe('active');
    expect(String(blank.electedOn)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('builds the payments query without empty filters and checks the range', () => {
    expect(buildPaymentQuery({ page: 2, sort: '-amount', search: ' RCT ', method: 'upi', from: '', to: '2026-04-30' })).toBe('page=2&pageSize=25&sort=-amount&q=RCT&method=upi&to=2026-04-30');
    expect(rangeProblem('2026-04-05', '2026-04-01')).toMatch(/before/);
    expect(rangeProblem('2026-04-05', '2026-04-05')).toBeNull();
    expect(rangeProblem('', '2026-04-01')).toBeNull();
  });
});

const PAYMENTS = [
  { id: 'p2', number: 'RCT-2026-000002', studentId: 's2', studentName: 'Ravi Kumar', registrationCode: 'R-2', scheduleName: 'Term 1', yearName: '2026-27', method: 'upi', paidOn: '2026-04-04', reference: 'UPI-9', collectedBy: 'Asha', amount: 50000, status: 'paid', refunded: 0 },
  { id: 'p1', number: 'RCT-2026-000001', studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-1', scheduleName: 'Term 1', yearName: '2026-27', method: 'cash', paidOn: '2026-04-03', reference: null, collectedBy: null, amount: 100000, status: 'cancelled', refunded: 0 },
];

function mount(permissions: string[]) {
  const calls: string[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    calls.push(p + url.search);
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['fee'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'payments', label: 'Payments', order: 54 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/payments') {
      const upi = url.searchParams.get('method') === 'upi';
      const items = upi ? PAYMENTS.slice(0, 1) : PAYMENTS;
      return json(200, { items, page: { number: 1, size: 25, total: items.length }, totalAmount: upi ? 50000 : 1234500, currency: 'INR' });
    }
    if (p === '/payments/p2/receipt.pdf') return new Response(new Blob(['%PDF-1.4']), { status: 200, headers: { 'Content-Type': 'application/pdf' } });
    if (p === '/payments/p2')
      return json(200, { id: 'p2', number: 'RCT-2026-000002', studentName: 'Ravi Kumar', registrationCode: 'R-2', className: 'Class 5', sectionName: 'A', scheduleName: 'Term 1', yearName: '2026-27', method: 'upi', paidOn: '2026-04-04', reference: 'UPI-9', note: null, collectedBy: 'Asha', amount: 50000, lines: [{ kind: 'fee', label: 'Tuition fee', amount: 50000 }] });
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/payments']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('PaymentsPage', () => {
  it('lists payments newest first with the total of every match, filters by method and opens a receipt', async () => {
    const calls = mount(['fee.payments.view']);
    const user = userEvent.setup();
    await screen.findByText('RCT-2026-000001');
    expect(screen.getByText(/2 payments · ₹12,345 kept after refunds/)).toBeInTheDocument();
    expect(calls.find((c) => c.startsWith('/payments?'))).toContain('sort=-createdAt');
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Method'), 'upi');
    await waitFor(() => expect(screen.queryByText('RCT-2026-000001')).not.toBeInTheDocument());
    expect(screen.getByText(/1 payment · ₹500 kept after refunds/)).toBeInTheDocument();
    expect(calls.at(-1)).toContain('method=upi');
    await user.click(screen.getByRole('button', { name: 'Open receipt RCT-2026-000002' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Tuition fee');
    // no fee.fee_collection.view: no counter-only next-student button, but the PDF comes from the payment
    expect(screen.queryByRole('button', { name: 'Next student' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /PDF/ }));
    await waitFor(() => expect(calls).toContain('/payments/p2/receipt.pdf'));
    expect(calls.some((c) => c.startsWith('/fee-collection/receipts/'))).toBe(false);
  });
  it('does not ask the server for an impossible date range', async () => {
    const calls = mount(['fee.payments.view', 'fee.fee_collection.view']);
    const user = userEvent.setup();
    await screen.findByText('RCT-2026-000001');
    const before = calls.filter((c) => c.startsWith('/payments?')).length;
    await user.type(screen.getByLabelText('From'), '2026-04-05');
    await user.type(screen.getByLabelText('To'), '2026-04-01');
    expect(await screen.findByRole('alert')).toHaveTextContent(/before the start/);
    expect(calls.filter((c) => c.startsWith('/payments?') && c.includes('to=2026-04-01'))).toHaveLength(0);
    expect(calls.filter((c) => c.startsWith('/payments?')).length).toBeGreaterThan(before);
  });
});

describe('StudentFeeElectionsPage scope', () => {
  function mountElections(permissions: string[], settings: { electionScope: string; locked: boolean }) {
    const puts: unknown[] = [];
    const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://x');
      const p = url.pathname.replace('/api/v1', '');
      if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
      if (p === '/me/access')
        return json(200, {
          user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['fee', 'iam'] }, permissions, scopes: {}, fieldMasks: {},
          workspace: { home: 'x', navigation: [{ screenId: 'student_fee_elections', label: 'Student fee elections', order: 59 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
        });
      if (p === '/fee-settings' && init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)));
        return json(200, { electionScope: 'schedule', locked: false });
      }
      if (p === '/fee-settings') return json(200, settings);
      if (p === '/fee-types') return json(200, { items: TYPES, page: { number: 1, size: 200, total: 3 } });
      if (p === '/student-fee-elections') return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
      return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
    }) as typeof fetch;
    render(
      <MemoryRouter initialEntries={['/student-fee-elections']}>
        <ShellApp session={createWebSession(fetchFn)} />
      </MemoryRouter>,
    );
    return puts;
  }
  it('lets the Admin switch to per schedule while no elections exist', async () => {
    const puts = mountElections(['fee.student_fee_elections.view', 'iam.institute_settings.manage'], { electionScope: 'year', locked: false });
    const user = userEvent.setup();
    expect(await screen.findByText(/recorded per academic year/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Record elections'), 'schedule');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(puts).toEqual([{ electionScope: 'schedule' }]));
    expect(await screen.findByText(/recorded per fee schedule/)).toBeInTheDocument();
  });
  it('shows the scope without a choice to others, and says when it is locked', async () => {
    mountElections(['fee.student_fee_elections.view'], { electionScope: 'schedule', locked: true });
    expect(await screen.findByText(/recorded per fee schedule/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Record elections')).not.toBeInTheDocument();
  });
  it('tells the Admin the scope is locked once elections exist', async () => {
    mountElections(['fee.student_fee_elections.view', 'iam.institute_settings.manage'], { electionScope: 'year', locked: true });
    expect(await screen.findByText(/cannot change now that elections are recorded/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Record elections')).not.toBeInTheDocument();
  });
});
