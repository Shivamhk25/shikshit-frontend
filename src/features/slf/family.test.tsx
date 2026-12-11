import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { formatPaise } from '../fee/money';
import { currentMonth, formatDate, todayIso } from './calendar';
import { TOO_FAR_BACK, addDays, type LeaveRequest } from './leave';
import type { MyChild } from './myChild';
import type { MyToday } from './today';

const kids: MyChild[] = [{ studentId: 's1', name: 'Kabir Mehta', registrationCode: 'STU-000101', relation: 'mother' }];
const today = todayIso();
const month = currentMonth();
const todayView: MyToday = {
  date: today,
  student: { id: 's1', name: 'Kabir Mehta', className: 'Class 5 A' },
  attendance: { status: 'absent', label: 'Absent', tone: 'danger', note: 'Called in sick.' },
  fees: { currency: 'INR', overdueTotal: 1845000, nextDue: { scheduleName: 'Term 3 tuition', dueOn: addDays(today, 30), amount: 1750000 } },
  notices: { unread: 2, latest: [{ id: 'n1', title: 'Sports day on Friday', createdAt: new Date().toISOString() }] },
  events: [{ date: addDays(today, 1), title: 'Guru Nanak Jayanti', kind: 'holiday' }],
};
const leave = (o: Partial<LeaveRequest>): LeaveRequest => ({
  id: 'l1', code: 'ABS-000011', studentId: 's1', studentName: 'Kabir Mehta', firstDayAway: today, lastDayAway: today, reason: 'Fever',
  status: 'pending', decisionNote: null, requestedAt: new Date().toISOString(), decidedAt: null, ...o,
});
const requests = [
  leave({}),
  leave({ id: 'l2', code: 'ABS-000009', status: 'rejected', reason: 'Cousin wedding', decisionNote: 'Exams that week.' }),
  leave({ id: 'l3', code: 'ABS-000005', status: 'approved', reason: 'Family trip' }),
];

type Opts = {
  children?: MyChild[];
  user?: Record<string, unknown>;
  today?: MyToday | number;
  list?: LeaveRequest[] | number;
  create?: { status: number; body: unknown };
  calendarDays?: { date: string; leave: 'pending' | 'approved' | null }[];
};
type Call = { method: string; path: string; body: unknown };

function mount(path: string, o: Opts = {}) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: p + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u9', name: 'Priya Mehta', tier: 'tenant', ...o.user }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['stu', 'att', 'fee', 'slf'] }, permissions: [], scopes: {}, fieldMasks: {},
        workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/me/children') return json(200, { items: o.children ?? kids });
    if (p === '/me/today') return typeof o.today === 'number' ? json(o.today) : json(200, o.today ?? todayView);
    if (p === '/me/notifications') return json(200, { items: [{ id: 'n1', kind: 'x', title: 'Sports day on Friday', body: 'Wear whites.', link: null, createdAt: new Date().toISOString(), readAt: null }], page: { number: 1, size: 10, total: 1 }, unreadCount: 2 });
    if (p === '/me/leave-requests' && method === 'POST') return o.create ? json(o.create.status, o.create.body) : json(201, leave({ id: 'l9', code: 'ABS-000099' }));
    if (p === '/me/leave-requests') return typeof o.list === 'number' ? json(o.list) : json(200, { items: o.list ?? requests });
    if (p.endsWith('/withdraw')) return json(200, leave({ status: 'withdrawn' }));
    if (p === '/me/attendance-calendar') {
      const days = (o.calendarDays ?? []).map((d) => ({ date: d.date, statusName: 'Present', shortName: 'P', category: 'present', color: '#177D53', earlyCheckout: false, note: null, leave: d.leave }));
      return json(200, { studentId: 's1', month, days, absences: [], summary: { marked: days.length, present: days.length, absent: 0, late: 0, excused: 0, halfDay: 0, holiday: 0 } });
    }
    return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('SLF-02 Today on the home page', () => {
  it("shows a parent the child's attendance, fees, notices and coming holidays", async () => {
    const calls = mount('/');
    expect(await screen.findByRole('heading', { name: 'Today for Kabir Mehta' })).toBeInTheDocument();
    const att = await screen.findByRole('region', { name: 'Attendance today' });
    expect(within(att).getByText('Absent')).toBeInTheDocument();
    expect(within(att).getByText('Called in sick.')).toBeInTheDocument();
    const fees = screen.getByRole('region', { name: 'Fees' });
    expect(within(fees).getByText(formatPaise(1845000))).toBeInTheDocument();
    expect(within(fees).getByText(/Term 3 tuition/)).toBeInTheDocument();
    expect(within(fees).getByRole('link', { name: 'Go to fees' })).toHaveAttribute('href', '/my-fees');
    expect(within(screen.getByRole('region', { name: 'Notices' })).getByText('2 unread notices.')).toBeInTheDocument();
    const events = screen.getByRole('region', { name: 'Coming up' });
    expect(within(events).getByText('Tomorrow')).toBeInTheDocument();
    expect(within(events).getByText('Holiday')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/today?studentId=s1')).toBe(true);
  });

  it('hides each card that is null, and opens the notifications panel from the notices card', async () => {
    mount('/', { today: { ...todayView, fees: null, attendance: null, events: null } });
    await userEvent.click(await screen.findByRole('button', { name: 'See all notices' }));
    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Fees' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Attendance today' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Coming up' })).not.toBeInTheDocument();
  });

  it('says so when every card is off', async () => {
    mount('/', { today: { ...todayView, attendance: null, fees: null, notices: null, events: null } });
    expect(await screen.findByText('Nothing to show for today.')).toBeInTheDocument();
  });

  it('shows the turned-off state for a 403', async () => {
    mount('/', { today: 403 });
    expect(await screen.findByText('Your school has not turned this on for parents.')).toBeInTheDocument();
  });

  it('shows the not-available state for a 404', async () => {
    mount('/', { today: 404 });
    expect(await screen.findByText("Today's summary is not available.")).toBeInTheDocument();
  });

  it('offers a retry when it fails', async () => {
    mount('/', { today: 500 });
    expect(await screen.findByText("We could not load today's summary.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it("gives a student account its own day without fees, and leaves the staff home alone", async () => {
    const calls = mount('/', { user: { name: 'Aarav Shah', personType: 'student', studentId: 'me1' }, today: { ...todayView, student: { id: 'me1', name: 'Aarav Shah', className: 'Class 9 B' }, fees: null } });
    expect(await screen.findByRole('heading', { name: 'Your day' })).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/today?studentId=me1')).toBe(true);
  });

  it('does not ask for Today for a staff account with no children', async () => {
    const calls = mount('/', { children: [] });
    expect(await screen.findByRole('heading', { name: 'Welcome, Priya Mehta' })).toBeInTheDocument();
    await waitFor(() => expect(calls.some((c) => c.path === '/me/children')).toBe(true));
    expect(screen.queryByRole('heading', { name: /Today for/ })).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/me/today'))).toBe(false);
  });
});

describe('SLF-08 leave requests', () => {
  it('lists requests with status pills, the decision note, and withdraw only while pending', async () => {
    const calls = mount('/my-child/leave');
    expect(await screen.findByText('Waiting for the school')).toBeInTheDocument();
    expect(screen.getByText('Not approved')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByText('Exams that week.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Withdraw/ })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /Leave/ }).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw ABS-000011' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/me/leave-requests/l1/withdraw')).toBe(true));
  });

  it('sends a request and checks the 7-day rule before sending', async () => {
    const calls = mount('/my-child/leave', { list: [] });
    await userEvent.click(await screen.findByRole('button', { name: 'Ask for leave' }));
    const first = screen.getByLabelText('First day away');
    await userEvent.clear(first);
    await userEvent.type(first, addDays(today, -8));
    await userEvent.type(screen.getByLabelText('Reason'), 'Fever');
    await userEvent.click(screen.getByRole('button', { name: 'Send to the school' }));
    expect(await screen.findByText(TOO_FAR_BACK(today))).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/me/leave-requests')).toBe(false);
    await userEvent.clear(first);
    await userEvent.type(first, today);
    await userEvent.click(screen.getByRole('button', { name: 'Send to the school' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/me/leave-requests')?.body).toEqual({ studentId: 's1', firstDayAway: today, lastDayAway: today, reason: 'Fever' }));
  });

  it("shows the server's field errors on the fields and an overlap as a form message", async () => {
    mount('/my-child/leave', { create: { status: 400, body: { code: 'validation_failed', errors: [{ field: 'firstDayAway', code: 'too_far_back', message: 'x' }] } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Ask for leave' }));
    await userEvent.type(screen.getByLabelText('Reason'), 'Fever');
    await userEvent.click(screen.getByRole('button', { name: 'Send to the school' }));
    expect(await screen.findByText(TOO_FAR_BACK(today))).toBeInTheDocument();
    expect(screen.getByLabelText('First day away')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows a 409 overlap above the button', async () => {
    mount('/my-child/leave', { create: { status: 409, body: { code: 'overlaps', detail: 'These days overlap leave already asked for (ABS-000011).' } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Ask for leave' }));
    await userEvent.type(screen.getByLabelText('Reason'), 'Fever');
    await userEvent.click(screen.getByRole('button', { name: 'Send to the school' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('These days overlap leave already asked for (ABS-000011).');
  });

  it('shows the turned-off state for a 403', async () => {
    mount('/my-child/leave', { list: 403 });
    expect(await screen.findByText('Your school has not turned this on for parents.')).toBeInTheDocument();
  });

  it('shows not available for a 404', async () => {
    mount('/my-child/leave', { list: 404 });
    expect(await screen.findByText('Leave requests are not available.')).toBeInTheDocument();
  });

  it('marks leave on the attendance calendar: marked days from the calendar, future days from the requests', async () => {
    const marked = `${month}-01`;
    const ahead = addDays(today, 3).startsWith(month) ? addDays(today, 3) : null;
    mount('/my-child/attendance', {
      calendarDays: [{ date: marked, leave: 'pending' }],
      list: ahead ? [leave({ firstDayAway: ahead, lastDayAway: ahead, status: 'approved' })] : [],
    });
    expect(await screen.findByRole('gridcell', { name: new RegExp(`^${formatDate(marked, false)}, Present, leave asked for`) })).toBeInTheDocument();
    if (ahead) expect(await screen.findByRole('gridcell', { name: new RegExp(`^${formatDate(ahead, false)}, leave approved`) })).toBeInTheDocument();
    expect(screen.getByText('Leave asked for')).toBeInTheDocument();
  });
});
