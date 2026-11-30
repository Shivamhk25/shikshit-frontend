import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { buildRegisterQuery, formatBp, monthName, sliceBp } from './reports';

describe('fee report helpers', () => {
  it('registers both screens', () => {
    expect(registry.student_fee_collection_registers).toMatchObject({ permission: 'fee.student_fee_collection_register.view', web: { path: '/student-fee-collection-registers' } });
    expect(registry.fee_insights).toMatchObject({ permission: 'fee.fee_insights.view', parity: 'Both', web: { path: '/fee-insights' } });
    expect(NAV_ICONS.fee_insights).toBeDefined();
    expect(NAV_ICONS.student_fee_collection_registers).toBeDefined();
  });
  it('formats and builds queries', () => {
    expect(buildRegisterQuery({ scheduleId: 's1', classId: '', status: 'unpaid', search: ' Ra ', sort: '-due', page: 2 })).toBe('scheduleId=s1&page=2&pageSize=50&status=unpaid&sort=-due&q=Ra');
    expect(formatBp(4636)).toBe('46.4%');
    expect(monthName('2026-04')).toMatch(/Apr.*2026/);
    expect(sliceBp({ billed: 0, concession: 0, net: 0, collected: 0, lateFeeDue: 0, outstanding: 0 })).toBe(0);
    expect(sliceBp({ billed: 3, concession: 0, net: 3, collected: 1, lateFeeDue: 0, outstanding: 2 })).toBe(3333);
  });
});

const FIG = { billed: 1330000, concession: 25000, net: 1305000, collected: 605000, lateFeeDue: 7500, outstanding: 707500 };

function mount(path: string, permissions: string[]) {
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
        workspace: { home: 'x', navigation: [{ screenId: 'fee_insights', label: 'Fee insights', order: 53 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/fee-schedules') return json(200, { items: [{ id: 'sc1', name: 'Term 1' }], page: { total: 1 } });
    if (p === '/classes') return json(200, { items: [{ id: 'c5', name: 'Class 5' }], page: { total: 1 } });
    if (p === '/academic-years') return json(200, { items: [{ id: 'y1', name: '2026-27' }], page: { total: 1 } });
    if (p === '/fee-collection-register') {
      const unpaid = url.searchParams.get('status') === 'unpaid';
      const rows = [
        { studentId: 's1', studentName: 'Asha Rao', registrationCode: 'R-1', className: 'Class 5', sectionName: 'A', rollNumber: '1', billed: 750000, concession: 0, net: 750000, paid: 300000, lateFee: 0, due: 450000, status: 'partial' },
        { studentId: 's3', studentName: 'Kabir', registrationCode: 'R-3', className: 'Class 5', sectionName: 'B', rollNumber: '3', billed: 250000, concession: 0, net: 250000, paid: 0, lateFee: 5000, due: 255000, status: 'unpaid' },
      ];
      const items = unpaid ? rows.slice(1) : rows;
      return json(200, { items, page: { total: items.length }, totals: unpaid ? { students: 1, billed: 250000, concession: 0, net: 250000, paid: 0, lateFee: 5000, due: 255000 } : { students: 3, ...FIG, paid: 605000, lateFee: 7500, due: 907500 }, scheduleName: 'Term 1', dueDate: '2026-04-10', yearName: '2026-27', currency: 'INR' });
    }
    if (p === '/fee-insights/dashboard')
      return json(200, { yearId: 'y1', yearName: '2026-27', figures: FIG, penalty: 5000, refunded: 20000, efficiencyBp: 4636, currency: 'INR', byClass: [{ id: 'c5', name: 'Class 5', dueDate: null, figures: FIG }], bySchedule: [{ id: 'sc1', name: 'Term 1', dueDate: '2026-04-10', figures: FIG }] });
    if (p === '/fee-insights/trend') return json(200, { yearId: 'y1', yearName: '2026-27', currency: 'INR', months: [{ month: '2026-04', collected: 610000, refunded: 20000 }] });
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('RegisterPage', () => {
  it('opens on the schedule in the link, shows totals over every match and filters by status', async () => {
    const calls = mount('/student-fee-collection-registers?scheduleId=sc1', ['fee.student_fee_collection_register.view']);
    const user = userEvent.setup();
    await screen.findByText('Kabir');
    const foot = screen.getByRole('rowheader', { name: 'Total (3)' }).closest('tr')!;
    expect(within(foot).getByText('₹9,075')).toBeInTheDocument();
    expect(within(foot).getByText('₹75')).toBeInTheDocument();
    const kabir = screen.getByText('Kabir').closest('tr')!;
    expect(within(kabir).getByText('₹50')).toBeInTheDocument();
    expect(within(kabir).getByText('₹2,550')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Late fee' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Part paid' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Status'), 'unpaid');
    await waitFor(() => expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument());
    expect(calls.at(-1)).toContain('status=unpaid');
    expect(screen.getByRole('rowheader', { name: 'Total (1)' })).toBeInTheDocument();
  });
  it('asks for a schedule first', async () => {
    const calls = mount('/student-fee-collection-registers', ['fee.student_fee_collection_register.view']);
    expect(await screen.findByText('Choose a fee schedule to see its register.')).toBeInTheDocument();
    expect(calls.some((c) => c.startsWith('/fee-collection-register'))).toBe(false);
  });
});

describe('FeeInsightsPage', () => {
  it('shows the year figures, slices, trend and a drill-down to the register', async () => {
    const calls = mount('/fee-insights', ['fee.fee_insights.view', 'fee.student_fee_collection_register.view']);
    const user = userEvent.setup();
    const figures = await screen.findByRole('list', { name: 'Key figures' });
    expect(within(figures).getByText('₹13,050')).toBeInTheDocument();
    expect(within(figures).getByText('46.4% of net billed')).toBeInTheDocument();
    expect(within(figures).getByText('₹7,075')).toBeInTheDocument();
    expect(within(figures).getByText('Includes ₹75 of late fees accrued')).toBeInTheDocument();
    expect(within(figures).getByText('₹50')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Term 1' })).toHaveAttribute('href', '/student-fee-collection-registers?scheduleId=sc1');
    expect(screen.getByText('₹6,100')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Class'), 'c5');
    await waitFor(() => expect(calls.some((c) => c === '/fee-insights/dashboard?classId=c5')).toBe(true));
    expect(calls).toContain('/fee-insights/trend?classId=c5');
  });
  it('does not link to the register without its permission', async () => {
    mount('/fee-insights', ['fee.fee_insights.view']);
    await screen.findByRole('list', { name: 'Key figures' });
    expect(screen.queryByRole('link', { name: 'Term 1' })).not.toBeInTheDocument();
  });
});
