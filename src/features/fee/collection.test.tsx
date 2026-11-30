import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { paymentProblem, type FeeDues } from './collection';
import { studentConcessionsDescriptor, type StudentConcession } from './feeLinked';

const DUES: FeeDues = {
  studentId: 's2', studentName: 'Ravi Kumar', registrationCode: 'R-2', className: 'Class 5', sectionName: 'A', scheduleId: 'sc1', scheduleName: 'Term 1', dueDate: '2026-04-10', paidOn: '2026-04-25',
  lines: [{ feeTypeId: 't1', code: 'TF', name: 'Tuition fee', categoryName: 'Tuition', gross: 250000, concession: 25000, net: 225000, paid: 0, due: 225000 }],
  lateFees: [{ ruleId: 'r1', code: 'LF', amount: 3000, paid: 0, due: 3000 }], totalDue: 228000,
};

describe('fee collection helpers', () => {
  it('checks a payment before it is sent', () => {
    expect(paymentProblem(Number.NaN, 1000, 'cash', '')).toMatch(/amount/);
    expect(paymentProblem(0, 1000, 'cash', '')).toMatch(/amount/);
    expect(paymentProblem(1001, 1000, 'cash', '')).toMatch(/more than/);
    expect(paymentProblem(500, 1000, 'cheque', ' ')).toMatch(/cheque/);
    expect(paymentProblem(1000, 1000, 'cheque', 'CHQ-1')).toBe('');
  });
  it('registers the counter and the concessions screens', () => {
    expect(registry.fee_collection).toMatchObject({ permission: 'fee.fee_collection.view', parity: 'Both', web: { path: '/fee-collection' } });
    expect(registry.student_concessions?.web?.path).toBe('/student-concessions');
    expect(NAV_ICONS.fee_collection).toBeDefined();
    expect(NAV_ICONS.student_concessions).toBeDefined();
  });
  it('sends a concession value in hundredths, or null for the type default', () => {
    const types = [{ id: 't1', code: 'TF', name: 'Tuition fee', status: 'active' }];
    const d = studentConcessionsDescriptor(types);
    const row: StudentConcession = { id: 'c', studentId: 's', studentName: 'Asha', registrationCode: 'R-1', concessionTypeId: 'ct', concessionTypeCode: 'STF', concessionTypeName: 'Staff ward', valueType: 'percentage', value: 1000, effectiveFrom: '2026-04-01', effectiveUntil: null, note: null, feeTypes: [{ id: 't1', code: 'TF', name: 'Tuition fee' }], status: 'active' };
    expect(d.toInput(d.toForm(row))).toMatchObject({ value: 1000, effectiveUntil: null, feeTypeIds: ['t1'] });
    expect(d.toInput({ ...d.toForm(row), value: '' }).value).toBeNull();
    expect(d.toInput(blankValues(d.fields)).feeTypeIds).toEqual([]);
    expect(d.columns.find((c) => c.key === 'value')?.render?.(row)).toBe('10%');
  });
});

function mount(permissions: string[], payFails = 0) {
  const calls: { method: string; path: string; key: string | null; body?: Record<string, unknown> }[] = [];
  let failures = payFails;
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    calls.push({ method, path: p + url.search, key: headers.get('Idempotency-Key'), body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['fee'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'fee_collection', label: 'Fee collection', order: 54 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/fee-schedules') return json(200, { items: [{ id: 'sc1', name: 'Term 1', yearId: 'y1', status: 'active' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/classes') return json(200, { items: [{ id: 'c5', name: 'Class 5' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/class-section-mappings') return json(200, { items: [{ classId: 'c5', sectionId: 'sa', sectionName: 'A', yearId: 'y1' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/fee-collection/roster') return json(200, { items: [{ studentId: 's2', name: 'Ravi Kumar', registrationCode: 'R-2', rollNumber: '2', totalDue: 228000, paid: 0 }] });
    if (p === '/fee-collection/dues') return json(200, DUES);
    if (p === '/fee-collection/payments') {
      if (failures > 0) {
        failures--;
        throw new TypeError('Failed to fetch');
      }
      return json(201, { id: 'rc1', number: 'RCT-2026-000001', studentName: 'Ravi Kumar', registrationCode: 'R-2', className: 'Class 5', sectionName: 'A', scheduleName: 'Term 1', yearName: '2026-27', method: 'cash', paidOn: '2026-04-25', reference: null, note: null, collectedBy: 'Asha', amount: 100000, lines: [{ kind: 'late_fee', label: 'Late fee (LF)', amount: 3000 }, { kind: 'fee', label: 'Tuition fee', amount: 97000 }] });
    }
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/fee-collection']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

async function openRavi() {
  const user = userEvent.setup();
  await screen.findByRole('option', { name: 'Term 1' });
  await screen.findByRole('option', { name: 'Class 5' });
  await user.selectOptions(screen.getByLabelText('Fee schedule'), 'sc1');
  await user.selectOptions(screen.getByLabelText('Class'), 'c5');
  await waitFor(() => expect(within(screen.getByLabelText('Section')).getAllByRole('option')).toHaveLength(2));
  await user.selectOptions(screen.getByLabelText('Section'), 'sa');
  await user.click(await screen.findByRole('button', { name: /Collect\s*for Ravi Kumar/ }));
  await screen.findByText('Late fee (LF)');
  return user;
}

describe('FeeCollectionPage', () => {
  it('takes a partial payment in paise with an Idempotency-Key and shows the receipt', async () => {
    const calls = mount(['fee.fee_collection.view', 'fee.fee_collection.create']);
    const user = await openRavi();
    const amount = screen.getByLabelText('Amount received (₹)');
    expect(amount).toHaveValue('2280');
    await user.clear(amount);
    await user.type(amount, '1000');
    await user.click(screen.getByRole('button', { name: 'Take ₹1,000' }));
    expect(await screen.findByRole('heading', { name: 'Receipt RCT-2026-000001' })).toBeInTheDocument();
    const post = calls.find((c) => c.path === '/fee-collection/payments');
    expect(post?.body).toMatchObject({ studentId: 's2', scheduleId: 'sc1', method: 'cash', amount: 100000 });
    expect(post?.key).toBeTruthy();
  });
  it('retries a payment lost to the network with the same key, so it cannot be taken twice', async () => {
    const calls = mount(['fee.fee_collection.view', 'fee.fee_collection.create'], 1);
    const user = await openRavi();
    await user.click(screen.getByRole('button', { name: /^Take/ }));
    await waitFor(() => expect(calls.filter((c) => c.path === '/fee-collection/payments')).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: /^Take/ }));
    await screen.findByRole('heading', { name: 'Receipt RCT-2026-000001' });
    const keys = calls.filter((c) => c.path === '/fee-collection/payments').map((c) => c.key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });
  it('refuses more than is due before sending, and lets a view-only role look only', async () => {
    mount(['fee.fee_collection.view', 'fee.fee_collection.create']);
    const user = await openRavi();
    const amount = screen.getByLabelText('Amount received (₹)');
    await user.clear(amount);
    await user.type(amount, '5000');
    expect(screen.getByRole('alert')).toHaveTextContent('more than is due');
    expect(screen.getByRole('button', { name: /^Take/ })).toBeDisabled();
  });
  it('shows what is owed without the payment form to a view-only role', async () => {
    mount(['fee.fee_collection.view']);
    await openRavi();
    expect(screen.queryByLabelText('Amount received (₹)')).toBeNull();
    expect(screen.getByText('You can see what is owed but not take payments.')).toBeInTheDocument();
  });
});
