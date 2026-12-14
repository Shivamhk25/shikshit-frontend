import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { NO_FILTERS, drillHref, formatBp, insightsQuery, monthRange, rangeProblem, showsDrafts, type AssignmentDashboard, type AssignmentFigures, type AssignmentTrend } from './insights';

const fig = (o: Partial<AssignmentFigures> = {}): AssignmentFigures => ({ assignments: 4, recipients: 120, submitted: 75, late: 6, pendingReview: 9, scored: 50, submissionBp: 6250, averageScoreBp: 7133, ...o });
const dashboard = (o: Partial<AssignmentDashboard> = {}): AssignmentDashboard => ({
  yearId: 'y1', yearName: '2026-27', from: null, to: null, figures: fig(),
  byClassSection: [{ id: 'cs1', name: 'Class 5 A', figures: fig({ submissionBp: 9999 }) }],
  bySubject: [{ id: 'sub1', name: 'Mathematics', figures: fig({ averageScoreBp: null, scored: 0 }) }],
  byTeacher: [{ id: 'u2', name: 'Ravi Nair', figures: fig(), drafts: null }],
  recent: [{ id: 'a1', code: 'ASG-000045', title: 'Fractions worksheet', dueOn: '2026-07-08', lifecycle: 'published', className: 'Class 5', sectionName: 'A', subjectName: 'Mathematics', teacherName: 'Ravi Nair', figures: fig() }],
  ...o,
});
const trend: AssignmentTrend = { yearId: 'y1', yearName: '2026-27', months: [{ id: '2026-07', name: '2026-07', figures: fig() }, { id: '2026-08', name: '2026-08', figures: fig({ recipients: 0, submitted: 0, submissionBp: null }) }] };

describe('assignment insights helpers', () => {
  it('writes basis points as a truncated percentage, and null as a dash', () => {
    expect(formatBp(6250)).toBe('62.5%');
    expect(formatBp(9999)).toBe('99.9%');
    expect(formatBp(10000)).toBe('100%');
    expect(formatBp(0)).toBe('0%');
    expect(formatBp(5)).toBe('0%');
    expect(formatBp(null)).toBe('—');
    expect(formatBp(undefined)).toBe('—');
  });

  it('sends only the filters chosen, and checks the dates first', () => {
    expect(insightsQuery(NO_FILTERS)).toBe('');
    expect(insightsQuery({ ...NO_FILTERS, from: '2026-07-01', subjectId: 'sub1' })).toBe('?from=2026-07-01&subjectId=sub1');
    expect(rangeProblem({ from: '2026-07-02', to: '2026-07-01' })).toMatch(/before/);
    expect(rangeProblem({ from: '2026-07-01', to: '' })).toBe('');
    expect(rangeProblem({ from: '2026-07-01', to: '2026-07-01' })).toBe('');
  });

  it('builds drill-down links with the list filters: counted, year, due dates, class section and subject', () => {
    const f = { yearId: '', from: '2026-07-01', to: '2026-07-31', classSectionId: 'cs1', subjectId: 'sub1' };
    const href = new URL(drillHref('assignment-submissions', 'y1', f, { late: 'true' }), 'http://x');
    expect(href.pathname).toBe('/assignment-submissions');
    expect(Object.fromEntries(href.searchParams)).toEqual({ counted: 'true', yearId: 'y1', dueFrom: '2026-07-01', dueTo: '2026-07-31', classSectionId: 'cs1', subjectId: 'sub1', late: 'true' });
    expect(drillHref('assignments', 'y1', NO_FILTERS)).toBe('/assignments?counted=true&yearId=y1');
  });

  it('turns a trend month into due dates, kept inside the dates chosen', () => {
    expect(monthRange('2026-02', NO_FILTERS)).toEqual({ dueFrom: '2026-02-01', dueTo: '2026-02-28' });
    expect(monthRange('2028-02', NO_FILTERS)).toEqual({ dueFrom: '2028-02-01', dueTo: '2028-02-29' });
    expect(monthRange('2026-07', { from: '2026-07-10', to: '2026-07-20' })).toEqual({ dueFrom: '2026-07-10', dueTo: '2026-07-20' });
  });

  it('is registered with the server id, permission, web path, mobile route and icon', () => {
    expect(registry.assignment_insights).toMatchObject({ permission: 'asg.assignment_insights.view', parity: 'Companion', web: { path: '/assignment-insights' }, mobile: { route: '/assignment-insights' } });
    expect(NAV_ICONS.assignment_insights).toBeDefined();
  });
});

const INSIGHTS = 'asg.assignment_insights.view';
const LISTS = ['asg.assignments.view', 'asg.assignment_submissions.view'];

function mount(path: string, opts: { permissions: string[]; scopes?: Record<string, string[]>; dash?: AssignmentDashboard; fail?: number }) {
  const calls: string[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const page = (items: unknown[]) => json(200, { items, page: { number: 1, size: 200, total: items.length } });
  const fetchFn = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    calls.push(p + url.search);
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u2', name: 'Ravi', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['asg', 'aca'] }, permissions: opts.permissions, scopes: opts.scopes ?? {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'assignment_insights', label: 'Assignment insights', order: 53 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/academic-years') return page([{ id: 'y1', name: '2026-27' }]);
    if (p === '/class-section-mappings') return page([{ id: 'cs1', yearId: 'y1', yearName: '2026-27', className: 'Class 5', sectionName: 'A' }, { id: 'cs2', yearId: 'y1', yearName: '2026-27', className: 'Class 6', sectionName: 'B' }]);
    if (p === '/subjects') return page([{ id: 'sub1', name: 'Mathematics' }]);
    if (p === '/assignment-insights/dashboard') return opts.fail ? json(opts.fail, { detail: 'The figures could not be loaded.' }) : json(200, opts.dash ?? dashboard());
    if (p === '/assignment-insights/trend') return opts.fail ? json(opts.fail, {}) : json(200, trend);
    if (p === '/assignments' || p === '/assignment-submissions') return page([]);
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

const query = (href: string | null) => Object.fromEntries(new URL(href ?? '', 'http://x').searchParams);

describe('AssignmentInsightsPage', () => {
  it('shows the figures, a dash where nothing is scored, and links every KPI to its list with the same filters', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS, ...LISTS] });
    const kpis = await screen.findByRole('list', { name: 'Key figures' });
    expect(within(kpis).getByText('62.5%')).toBeInTheDocument();
    expect(within(kpis).getByText('71.3%')).toBeInTheDocument();
    expect(within(kpis).getByRole('link', { name: 'Assignments, open the list' })).toHaveAttribute('href', '/assignments?counted=true&yearId=y1');
    expect(query(within(kpis).getByRole('link', { name: 'Late, open the late submissions' }).getAttribute('href'))).toEqual({ counted: 'true', yearId: 'y1', late: 'true' });
    expect(query(within(kpis).getByRole('link', { name: 'To review, open the submissions waiting' }).getAttribute('href'))).toEqual({ counted: 'true', yearId: 'y1', stage: 'submitted' });
    expect(within(screen.getByRole('region', { name: 'By class section' })).getByText(/99\.9%/)).toBeInTheDocument();
    const subjects = screen.getByRole('region', { name: 'By subject' });
    expect(within(subjects).getByText('—')).toBeInTheDocument();
    expect(within(subjects).getByRole('link', { name: 'Mathematics, open its assignments' })).toHaveAttribute('href', '/assignments?counted=true&yearId=y1&subjectId=sub1');
    expect(within(subjects).getByRole('link', { name: 'Mathematics, open its submissions' })).toHaveAttribute('href', '/assignment-submissions?counted=true&yearId=y1&subjectId=sub1');
    // the submissions list takes no teacher: a teacher's row links its assignments only
    const teachers = screen.getByRole('region', { name: 'By teacher' });
    expect(within(teachers).getByRole('link', { name: 'Ravi Nair, open its assignments' })).toHaveAttribute('href', '/assignments?counted=true&yearId=y1&teacherId=u2');
    expect(within(teachers).queryByRole('link', { name: /open its submissions/ })).toBeNull();
    // a trend month with nobody to expect is a dash, and its month links the due dates of that month
    expect(screen.getByRole('link', { name: 'Jul 2026, open its assignments' })).toHaveAttribute('href', '/assignments?counted=true&yearId=y1&dueFrom=2026-07-01&dueTo=2026-07-31');
  });

  it('sends the chosen dates, class section and subject to the server and into the links', async () => {
    const calls = mount('/assignment-insights', { permissions: [INSIGHTS, ...LISTS] });
    await screen.findByRole('list', { name: 'Key figures' });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Due from'), '2026-07-01');
    await waitFor(() => expect(screen.getByLabelText('Class section')).toHaveTextContent('Class 5 A'));
    await user.selectOptions(screen.getByLabelText('Class section'), 'cs1');
    await waitFor(() => expect(calls.some((c) => c.startsWith('/assignment-insights/dashboard') && c.includes('from=2026-07-01') && c.includes('classSectionId=cs1'))).toBe(true));
    expect(calls.some((c) => c.startsWith('/assignment-insights/trend') && c.includes('classSectionId=cs1'))).toBe(true);
    await waitFor(() => expect(query(screen.getByRole('link', { name: 'Handed in, open the submissions' }).getAttribute('href'))).toEqual({ counted: 'true', yearId: 'y1', dueFrom: '2026-07-01', classSectionId: 'cs1' }));
  });

  it('offers a teacher only their own class sections', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS, ...LISTS], scopes: { 'asg.assignment_insights': ['class_section:cs1'] } });
    await screen.findByRole('list', { name: 'Key figures' });
    const select = screen.getByLabelText('Class section');
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['All my class sections', 'Class 5 A (2026-27)']));
  });

  it('shows the figures without links to lists the person may not open', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS] });
    const kpis = await screen.findByRole('list', { name: 'Key figures' });
    expect(within(kpis).getByText('62.5%')).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: /open/ })).toEqual([]);
  });

  it('has an empty state when nothing is counted', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS, ...LISTS], dash: dashboard({ figures: fig({ assignments: 0, recipients: 0, submitted: 0, submissionBp: null, averageScoreBp: null }), byClassSection: [], bySubject: [], byTeacher: [], recent: [] }) });
    expect(await screen.findByRole('heading', { name: 'No assignments to count yet' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Key figures' })).toBeNull();
  });

  it('offers a retry when the figures fail, and says plainly when the server refuses', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS], fail: 500 });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The figures could not be loaded.');
  });

  it('says so when the server refuses the figures', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS], fail: 403 });
    expect(await screen.findByText('You do not have permission to see assignment insights.')).toBeInTheDocument();
  });

  it('is not available without the view permission, and does not ask for the figures', async () => {
    const calls = mount('/assignment-insights', { permissions: LISTS });
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(calls.some((c) => c.startsWith('/assignment-insights'))).toBe(false);
  });
});

describe('drill-down filters on the lists', () => {
  it('opens the assignments list with the filters from the link, including a teacher chosen there', async () => {
    const calls = mount('/assignments?counted=true&yearId=y1&dueFrom=2026-07-01&dueTo=2026-07-31&subjectId=sub1&teacherId=u2', { permissions: [INSIGHTS, ...LISTS] });
    await waitFor(() => expect(calls.some((c) => c.startsWith('/assignments?'))).toBe(true));
    const list = new URL(calls.find((c) => c.startsWith('/assignments?'))!, 'http://x').searchParams;
    expect(Object.fromEntries(['counted', 'yearId', 'dueFrom', 'dueTo', 'subjectId', 'teacherId'].map((k) => [k, list.get(k)]))).toEqual({ counted: 'true', yearId: 'y1', dueFrom: '2026-07-01', dueTo: '2026-07-31', subjectId: 'sub1', teacherId: 'u2' });
    expect(screen.getByRole('checkbox', { name: 'Counted in insights' })).toBeChecked();
    expect(screen.getByLabelText('Due from')).toHaveValue('2026-07-01');
    await userEvent.click(screen.getByRole('button', { name: /Teacher: chosen on the previous screen/ }));
    await waitFor(() => expect(calls.some((c) => c.startsWith('/assignments?') && !c.includes('teacherId'))).toBe(true));
    expect(screen.queryByRole('button', { name: /Teacher: chosen/ })).toBeNull();
  });

  it('shows no teacher chip when no link chose one', async () => {
    mount('/assignments', { permissions: LISTS });
    await screen.findByRole('checkbox', { name: 'Counted in insights' });
    expect(screen.queryByRole('button', { name: /Teacher: chosen/ })).toBeNull();
  });

  it('opens the submissions list with the late and counted filters from the link', async () => {
    const calls = mount('/assignment-submissions?counted=true&yearId=y1&late=true&classSectionId=cs1', { permissions: [INSIGHTS, ...LISTS] });
    await waitFor(() => expect(calls.some((c) => c.startsWith('/assignment-submissions?'))).toBe(true));
    const list = new URL(calls.find((c) => c.startsWith('/assignment-submissions?'))!, 'http://x').searchParams;
    expect([list.get('counted'), list.get('late'), list.get('classSectionId'), list.get('yearId')]).toEqual(['true', 'true', 'cs1', 'y1']);
  });
});

describe('founder answer A-39 (d): drafts per teacher', () => {
  const zero = fig({ assignments: 0, recipients: 0, submitted: 0, late: 0, pendingReview: 0, scored: 0, submissionBp: null, averageScoreBp: null });
  const schoolWide = dashboard({ byTeacher: [{ id: 'u2', name: 'Ravi Nair', figures: fig(), drafts: 0 }, { id: 'u3', name: 'Meera Iyer', figures: zero, drafts: 3 }] });

  it('shows the column only when the server sent counts', () => {
    expect(showsDrafts(schoolWide.byTeacher)).toBe(true);
    expect(showsDrafts([{ id: 'u2', name: 'Ravi Nair', figures: fig(), drafts: null }])).toBe(false);
    expect(showsDrafts([])).toBe(false);
    // no drafts anywhere is still a count (0), so a school-wide viewer keeps the column
    expect(showsDrafts([{ id: 'u2', name: 'Ravi Nair', figures: fig(), drafts: 0 }])).toBe(true);
  });

  it('a school-wide viewer sees a Drafts column in the by-teacher table, zero included, and nowhere else', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS, ...LISTS], dash: schoolWide });
    const teachers = await screen.findByRole('region', { name: 'By teacher' });
    expect(within(teachers).getByRole('columnheader', { name: 'Drafts' })).toBeInTheDocument();
    const meera = within(teachers).getByRole('row', { name: /Meera Iyer/ });
    expect(within(meera).getAllByRole('cell').at(-1)).toHaveTextContent('3');
    const ravi = within(teachers).getByRole('row', { name: /Ravi Nair/ });
    expect(within(ravi).getAllByRole('cell').at(-1)).toHaveTextContent('0');
    expect(within(screen.getByRole('region', { name: 'By subject' })).queryByRole('columnheader', { name: 'Drafts' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'By class section' })).queryByRole('columnheader', { name: 'Drafts' })).toBeNull();
  });

  it('a viewer limited to class sections (drafts null) sees no Drafts column', async () => {
    mount('/assignment-insights', { permissions: [INSIGHTS, ...LISTS], scopes: { 'asg.assignment_insights': ['class_section:cs1'] } });
    const teachers = await screen.findByRole('region', { name: 'By teacher' });
    expect(within(teachers).getByText('Ravi Nair')).toBeInTheDocument();
    expect(within(teachers).queryByRole('columnheader', { name: 'Drafts' })).toBeNull();
    expect(within(within(teachers).getByRole('row', { name: /Ravi Nair/ })).getAllByRole('cell')).toHaveLength(5);
  });
});
