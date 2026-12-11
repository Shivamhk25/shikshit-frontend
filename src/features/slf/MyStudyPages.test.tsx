import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { todayIso } from './calendar';
import type { MyChild } from './myChild';
import { addDays, weekDays, weekStart, type MyAssignment, type MyDiaryWeek } from './myStudy';

const kids: MyChild[] = [{ studentId: 's1', name: 'Kabir Mehta', registrationCode: 'STU-000101', relation: 'mother' }];
const student = { name: 'Aarav Shah', personType: 'student', studentId: 'me1' };
const today = todayIso();
const monday = weekStart(today);

function week(weekOf: string, withEntries = true): MyDiaryWeek {
  return {
    weekOf,
    days: weekDays(weekOf).map((date, i) => ({
      date,
      entries:
        withEntries && i === 1
          ? [
              { id: 'e1', subjectName: null, period: null, taught: null, homework: 'Bring a leaf for the science table.', homeworkDue: null, familyNote: 'Sports day kit on Friday.', teacherName: 'Ms Rao' },
              { id: 'e2', subjectName: 'Mathematics', period: 2, taught: 'Fractions on a number line.', homework: 'Exercise 4.2, questions 1 to 6.', homeworkDue: addDays(date, 2), familyNote: null, teacherName: 'Mr Iyer' },
            ]
          : [],
    })),
  };
}

const base: MyAssignment = { id: 'a1', title: 'Essay on the monsoon', subjectName: 'English', dueOn: addDays(today, 2), allowLate: false, allowChanges: true, submission: null, instructions: 'Write 300 words.' };

type Opts = { user?: Record<string, unknown>; diary?: number; empty?: boolean; list?: number; items?: MyAssignment[]; put?: { status: number; code?: string } };
type Call = { method: string; path: string; body: unknown };

function mount(path: string, o: Opts = {}) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const items = o.items ?? [base];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: p + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u9', name: 'Priya Mehta', tier: 'tenant', ...o.user }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['stu', 'aca', 'asg'] }, permissions: [], scopes: {}, fieldMasks: {},
        workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/me/children') return json(200, { items: kids });
    if (p === '/me/diary') return o.diary ? json(o.diary) : json(200, week(weekStart(url.searchParams.get('weekOf') ?? today), !o.empty));
    if (p === '/me/assignments') return o.list ? json(o.list) : json(200, { items });
    if (p.endsWith('/submission') && method === 'PUT') {
      if (o.put) return json(o.put.status, { code: o.put.code });
      const a = items.find((x) => p.includes(x.id)) ?? base;
      return json(200, { ...a, submission: { status: 'submitted', submittedAt: new Date().toISOString(), late: today > a.dueOn, score: null, maxScore: 10, feedback: null, text: (JSON.parse(String(init?.body)) as { text: string }).text } });
    }
    if (p.startsWith('/me/assignments/')) return json(200, items.find((x) => p.endsWith(x.id)) ?? base);
    return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('SLF-04 diary page', () => {
  it('shows this week Monday to Sunday with each entry, and moves between weeks', async () => {
    const calls = mount('/my-child/diary');
    expect(await screen.findByText('Exercise 4.2, questions 1 to 6.')).toBeInTheDocument();
    expect(screen.getByText('Fractions on a number line.')).toBeInTheDocument();
    expect(screen.getByText('Sports day kit on Friday.')).toBeInTheDocument();
    expect(screen.getByText('All day, Ms Rao')).toBeInTheDocument();
    expect(screen.getByText('Period 2, Mr Iyer')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7);
    expect(calls.some((c) => c.path === `/me/diary?studentId=s1&weekOf=${monday}`)).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    await waitFor(() => expect(calls.some((c) => c.path === `/me/diary?studentId=s1&weekOf=${addDays(monday, -7)}`)).toBe(true));
    await userEvent.click(await screen.findByRole('button', { name: 'Back to this week' }));
    expect(screen.queryByRole('button', { name: 'Back to this week' })).not.toBeInTheDocument();
  });

  it('says so when the week has nothing written', async () => {
    mount('/my-child/diary', { empty: true });
    expect(await screen.findByText('Nothing in the diary this week.')).toBeInTheDocument();
  });

  it('shows the turned-off state for a 403', async () => {
    mount('/my-child/diary', { diary: 403 });
    expect(await screen.findByText(/has not turned this on for parents/)).toBeInTheDocument();
  });

  it('shows not available for a 404', async () => {
    mount('/my-child/diary', { diary: 404 });
    expect(await screen.findByText('The diary is not available.')).toBeInTheDocument();
  });

  it('offers Try again when the week cannot be loaded', async () => {
    mount('/my-child/diary', { diary: 500 });
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });

  it('gives a student their own diary under Me', async () => {
    const calls = mount('/my-child/diary', { user: student });
    expect(await screen.findByText('My class diary, this week')).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/me/diary?studentId=me1'))).toBe(true);
    expect(within(screen.getByRole('navigation', { name: /main/i })).getByRole('link', { name: 'My homework' })).toHaveAttribute('href', '/my-child/homework');
  });
});

describe('SLF-05 homework page', () => {
  it('lists what is due and filters by submitted and all', async () => {
    const calls = mount('/my-child/homework');
    const row = await screen.findByRole('button', { name: /Essay on the monsoon/ });
    expect(within(row).getByText('To do')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/assignments?studentId=s1&status=due')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Submitted' }));
    expect(screen.getByRole('button', { name: 'Submitted' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(calls.some((c) => c.path === '/me/assignments?studentId=s1&status=submitted')).toBe(true));
  });

  it('shows an empty list with the way to all homework', async () => {
    mount('/my-child/homework', { items: [] });
    expect(await screen.findByText('Nothing is due.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'See all homework' }));
    expect(await screen.findByText('No homework yet.')).toBeInTheDocument();
  });

  it('shows the turned-off state for a 403', async () => {
    mount('/my-child/homework', { list: 403 });
    expect(await screen.findByText(/has not turned this on for parents/)).toBeInTheDocument();
  });

  it('shows not available for a 404', async () => {
    mount('/my-child/homework', { list: 404 });
    expect(await screen.findByText('Homework is not available.')).toBeInTheDocument();
  });

  it('submits work from the detail', async () => {
    const calls = mount('/my-child/homework');
    await userEvent.click(await screen.findByRole('button', { name: /Essay on the monsoon/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Write 300 words.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit work' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Write the work before submitting.');
    await userEvent.type(within(dialog).getByLabelText('The work'), 'The monsoon arrives in June.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit work' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/assignments/a1/submission', body: { studentId: 's1', text: 'The monsoon arrives in June.' } }));
    expect(await within(dialog).findByLabelText('Replace the work')).toHaveValue('The monsoon arrives in June.');
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Work submitted.');
  });

  it('flags late work before it is sent', async () => {
    mount('/my-child/homework', { items: [{ ...base, dueOn: addDays(today, -1), allowLate: true }] });
    await userEvent.click(await screen.findByRole('button', { name: /Essay on the monsoon/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('The due date has passed. This work will be marked late.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Submit late' })).toBeInTheDocument();
  });

  it('does not offer a form for closed or scored work and shows the feedback', async () => {
    const scored: MyAssignment = { ...base, id: 'a2', title: 'Map work', submission: { status: 'reviewed', submittedAt: '2026-11-20T05:00:00Z', late: true, score: 8, maxScore: 10, feedback: 'Neat labels.', text: 'Rivers of India' } };
    mount('/my-child/homework', { items: [{ ...base, dueOn: addDays(today, -1) }, scored] });
    const closedRow = await screen.findByRole('button', { name: /Essay on the monsoon/ });
    expect(within(closedRow).getByText('Not submitted')).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /Map work/ });
    expect(within(row).getByText('Late')).toBeInTheDocument();
    expect(within(row).getByText('Score 8 / 10')).toBeInTheDocument();
    await userEvent.click(closedRow);
    let dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/no longer takes work/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /Map work/ }));
    dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Neat labels.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows the server refusal in plain words', async () => {
    mount('/my-child/homework', { put: { status: 409, code: 'already_scored' } });
    await userEvent.click(await screen.findByRole('button', { name: /Essay on the monsoon/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(await within(dialog).findByLabelText('The work'), 'Done');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit work' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The teacher has already scored this work');
  });
});
