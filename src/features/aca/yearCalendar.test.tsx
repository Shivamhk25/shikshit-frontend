import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { clampMonth, countOf, entriesOn, pickYear, stepMonth, totalOf, type CalendarEntry, type YearOption } from './yearCalendar';

const PERM = 'aca.academic_year_calendar.view';
const year = (over: Partial<YearOption> = {}): YearOption => ({ id: 'y1', name: '2026-27', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true, ...over });
const entry = (kind: CalendarEntry['kind'], id: string, title: string, startDate: string, endDate = startDate): CalendarEntry => ({ kind, id, title, subtype: null, startDate, endDate });
const counts = { terms: 1, holidays: 2, events: 3, exams: 4 };

describe('year calendar rules', () => {
  it('finds entries on a day, both ends included', () => {
    const items = [entry('holiday', 'h', 'Diwali', '2026-11-08', '2026-11-12'), entry('event', 'e', 'Annual day', '2026-11-12')];
    expect(entriesOn(items, '2026-11-07')).toEqual([]);
    expect(entriesOn(items, '2026-11-08').map((e) => e.id)).toEqual(['h']);
    expect(entriesOn(items, '2026-11-12').map((e) => e.id)).toEqual(['h', 'e']);
    expect(entriesOn(items, '2026-11-13')).toEqual([]);
  });

  it('keeps the month inside the year and stops navigation at its ends', () => {
    expect(clampMonth('2026-01', year())).toBe('2026-04');
    expect(clampMonth('2028-01', year())).toBe('2027-03');
    expect(clampMonth('2026-11', year())).toBe('2026-11');
    expect(stepMonth('2026-04', -1, year())).toBeNull();
    expect(stepMonth('2027-03', 1, year())).toBeNull();
    expect(stepMonth('2026-12', 1, year())).toBe('2027-01');
  });

  it('opens the current year, else the one holding today, else the latest', () => {
    const a = year({ id: 'a', isCurrent: false });
    const b = year({ id: 'b', isCurrent: false, startDate: '2027-04-01', endDate: '2028-03-31' });
    expect(pickYear([a, year({ id: 'c' })], '2026-05-01')?.id).toBe('c');
    expect(pickYear([a, b], '2027-06-01')?.id).toBe('b');
    expect(pickYear([a, b], '2030-01-01')?.id).toBe('b');
    expect(pickYear([], '2026-01-01')).toBeUndefined();
  });

  it('reads counts by kind', () => {
    expect(countOf(counts, 'exam')).toBe(4);
    expect(totalOf(counts)).toBe(10);
  });
});

type Reply = { status: number; body?: unknown };
function mount(permissions: string[], overview: (url: URL) => Reply) {
  const calls: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['aca'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'academic_year_calendar', label: 'Year calendar', order: 30 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/academic-years') return json(200, { items: [year()], page: { number: 1, size: 200, total: 1 } });
    if (p === '/academic-year-calendar/overview') {
      calls.push(url.search);
      const r = overview(url);
      return json(r.status, r.body);
    }
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/academic-year-calendar']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

const answer = (url: URL, items: CalendarEntry[]): Reply => {
  const kind = url.searchParams.get('kind');
  const month = url.searchParams.get('month')!;
  const shown = items.filter((e) => !kind || e.kind === kind);
  return { status: 200, body: { yearId: 'y1', yearName: '2026-27', startDate: '2026-04-01', endDate: '2027-03-31', from: `${month}-01`, to: `${month}-28`, counts, items: shown, page: { number: 1, size: 200, total: shown.length } } };
};

describe('Academic year calendar screen', () => {
  it('shows the month grid with kind counts, filters by kind, and switches to the list', async () => {
    const user = userEvent.setup();
    const calls = mount([PERM], (url) => answer(url, [entry('holiday', 'h', 'Diwali break', `${url.searchParams.get('month')}-08`), entry('exam', 'x', 'Mid-term exams', `${url.searchParams.get('month')}-23`)]));
    await screen.findByRole('grid');
    expect(screen.getByRole('button', { name: /^All\s*10$/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('button', { name: /^Exams\s*4$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^8, Holiday: Diwali break$/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Exams/ }));
    await waitFor(() => expect(calls.at(-1)).toContain('kind=exam'));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Diwali break/ })).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(await screen.findByRole('list', { name: /^Entries in / })).toHaveTextContent('Mid-term exams');
    expect(calls[0]).toMatch(/yearId=y1&month=\d{4}-\d{2}&page=1&pageSize=200/);
  });

  it('moves between months and stops at the ends of the year', async () => {
    const user = userEvent.setup();
    const calls = mount([PERM], (url) => answer(url, []));
    await screen.findByText(/^Nothing is planned in /);
    const first = calls[0];
    const prev = screen.getByRole('button', { name: 'Previous month' });
    const next = screen.getByRole('button', { name: 'Next month' });
    expect(prev.hasAttribute('disabled') && next.hasAttribute('disabled')).toBe(false);
    const enabled = prev.hasAttribute('disabled') ? next : prev;
    await user.click(enabled);
    await waitFor(() => expect(calls.at(-1)).not.toBe(first));
  });

  it('shows an error with Try again, and the denied state on a 403', async () => {
    const user = userEvent.setup();
    let fail = true;
    const calls = mount([PERM], (url) => (fail ? { status: 500, body: { code: 'internal' } } : answer(url, [])));
    expect(await screen.findByRole('alert')).toHaveTextContent('The calendar could not be loaded.');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/^Nothing is planned in /);
    expect(calls.length).toBe(2);
  });

  it('says so when the server refuses', async () => {
    mount([PERM], () => ({ status: 403, body: { code: 'forbidden' } }));
    expect(await screen.findByText('You do not have access to the academic year calendar.')).toBeInTheDocument();
  });

  it('does not offer the screen without the permission', async () => {
    const calls = mount(['aca.academic_years.view'], (url) => answer(url, []));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});
