import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { formatRate, indiaDay, insightsCsv, rangeProblem, type AttendanceInsights } from './insights';

const c = (present: number, absent: number) => ({ present, absent, late: 0, excused: 0, halfDay: 0, holiday: 0, total: present + absent });
const data: AttendanceInsights = {
  from: '2026-07-01', to: '2026-07-02', threshold: 75, registers: 2, counts: c(3, 1), rate: 75,
  trend: [{ date: '2026-07-01', counts: c(2, 0), rate: 100 }, { date: '2026-07-02', counts: c(1, 1), rate: 50 }],
  absentees: [{ studentId: 's2', name: 'Kabir, "K" Mehta', registrationCode: 'R-2', className: 'Class 5', sectionName: 'A', statusName: 'Absent' }],
  defaulters: [{ studentId: 's2', name: 'Kabir Mehta', registrationCode: 'R-2', className: 'Class 5', sectionName: 'A', rate: 50, days: 2 }],
};

describe('attendance insights helpers', () => {
  it('checks the dates before asking the server', () => {
    expect(rangeProblem({ from: '2026-07-02', to: '2026-07-01' })).toMatch(/before/);
    expect(rangeProblem({ from: '2026-01-01', to: '2026-07-01' })).toMatch(/92/);
    expect(rangeProblem({ from: '2026-07-01', to: '2026-09-30' })).toBe('');
  });
  it('writes rates, India dates and a CSV that quotes names', () => {
    expect(formatRate(56.3)).toBe('56.3%');
    expect(formatRate(null)).toBe('—');
    expect(indiaDay(0, new Date('2026-07-01T20:00:00Z'))).toBe('2026-07-02');
    const csv = insightsCsv(data);
    expect(csv).toContain('2026-07-02,1,1,0,0,0,0,2,50');
    expect(csv).toContain('"Kabir, ""K"" Mehta",R-2,Class 5,A,Absent');
  });
  it('is registered with its permission, path and icon', () => {
    expect(registry.attendance_insights?.permission).toBe('att.attendance_insights.view');
    expect(registry.attendance_insights?.web?.path).toBe('/attendance-insights');
    expect(NAV_ICONS.attendance_insights).toBeDefined();
  });
});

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
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['att'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'attendance_insights', label: 'Attendance insights', order: 49 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/academic-years') return json(200, { items: [{ id: 'y1', name: '2026-27' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/classes') return json(200, { items: [{ id: 'c5', name: 'Class 5' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/attendance-insights') return json(200, data);
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/attendance-insights']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('AttendanceInsightsPage', () => {
  it('shows the figures for the first year and refetches when the class changes', async () => {
    const calls = mount(['att.attendance_insights.view']);
    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Absent on 2026-07-02' })).toBeInTheDocument();
    expect(screen.getByText('50% of 2 days')).toBeInTheDocument();
    expect(calls.find((c) => c.startsWith('/attendance-insights'))).toContain('yearId=y1');
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Class'), 'c5');
    await waitFor(() => expect(calls.some((c) => c.startsWith('/attendance-insights') && c.includes('classId=c5'))).toBe(true));
  });
  it('is not offered without the view permission', async () => {
    mount([]);
    await waitFor(() => expect(screen.queryByText('75%')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Attendance insights' })).toBeNull();
  });
});
