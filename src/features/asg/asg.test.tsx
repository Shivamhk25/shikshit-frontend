import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { registry } from '../../shell/registry';
import { NAV_ICONS } from '../../shell/navIcons';
import { blankValues } from '../../crud/descriptor';
import { assignmentsDescriptor, type Assignment } from './assignments';
import { submissionsDescriptor, type AssignmentSubmission } from './submissions';

const A = ['view', 'create', 'edit', 'delete'].map((a) => `asg.assignments.${a}`);
const S = ['view', 'create', 'edit', 'delete'].map((a) => `asg.assignment_submissions.${a}`);

function assignment(n: number, o: Partial<Assignment> = {}): Assignment {
  return {
    id: `a${n}`, code: `ASG-00000${n}`, classSectionId: 'cs1', yearId: 'y1', yearName: '2026-27', className: 'Class 5', sectionName: 'A', subjectId: 'sub1', subjectName: 'Mathematics',
    teacherId: 'u1', teacherName: 'Asha Verma', title: `Fractions worksheet ${n}`, assignmentType: 'homework', instructions: null, assignedOn: '2026-07-01', dueOn: '2026-07-08',
    maxScore: 10, allowLate: false, allowChanges: false, lifecycle: 'draft', submissionCount: 0, status: 'active', createdAt: '2026-07-01T05:00:00Z', updatedAt: '2026-07-01T05:00:00Z', ...o,
  };
}

function submission(n: number, o: Partial<AssignmentSubmission> = {}): AssignmentSubmission {
  return {
    id: `s${n}`, assignmentId: 'a1', assignmentCode: 'ASG-000001', assignmentTitle: 'Fractions worksheet 1', dueOn: '2026-07-08', classSectionId: 'cs1', yearId: 'y1', yearCode: '2026-27',
    studentId: `st${n}`, registrationCode: `R-${n}`, studentName: `Student ${n}`, submittedOn: '2026-07-07', late: false, reference: null, obtainedScore: 8.5, stage: 'submitted', remarks: null,
    createdAt: '2026-07-07T05:00:00Z', updatedAt: '2026-07-07T05:00:00Z', ...o,
  };
}

const sections = [
  { id: 'cs1', yearName: '2026-27', className: 'Class 5', sectionName: 'A' },
  { id: 'cs2', yearName: '2026-27', className: 'Class 6', sectionName: 'B' },
];

/** A fake of the contract: /me/access with the given permissions and scopes, and the two asg lists. */
function fakeServer(opts: { permissions: string[]; scopes?: Record<string, string[]>; assignments?: Assignment[]; submissions?: AssignmentSubmission[]; failList?: boolean }) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'X-Access-Version': '1' } });
  const page = (items: unknown[]) => json(200, { items, page: { number: 1, size: 25, total: items.length } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path: path + url.search, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access') {
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['asg', 'aca'] },
        permissions: opts.permissions, scopes: opts.scopes ?? {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'home', label: 'Home', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    }
    if (path === '/class-section-mappings') return page(sections);
    if (path === '/subjects') return page([{ id: 'sub1', name: 'Mathematics' }]);
    if (path === '/colleagues') return page([{ id: 'u1', displayName: 'Asha Verma', label: 'Teacher' }]);
    if (path === '/assignments' && method === 'GET') return opts.failList ? json(500, { code: 'internal', detail: 'The list could not be loaded.' }) : page(opts.assignments ?? []);
    if (path === '/assignment-submissions' && method === 'GET') return opts.failList ? json(500, { code: 'internal' }) : page(opts.submissions ?? []);
    if ((path === '/assignments' || path === '/assignment-submissions') && method === 'POST') return json(201, { ...assignment(9), ...body });
    if (path.startsWith('/assignment-submissions/') && method === 'PUT') return json(200, { ...submission(1), ...body });
    return json(404, {});
  }) as typeof fetch;
  return { fetchFn, calls };
}

function mount(path: string, opts: Parameters<typeof fakeServer>[0]) {
  const server = fakeServer(opts);
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(server.fetchFn)} />
    </MemoryRouter>,
  );
  return server;
}

const optionTexts = (select: HTMLElement) => within(select).getAllByRole('option').map((o) => o.textContent);

describe('assignments screen', () => {
  it('shows each stage as its own pill: draft amber, published green, closed grey', async () => {
    mount('/assignments', { permissions: A, assignments: [assignment(1), assignment(2, { lifecycle: 'published' }), assignment(3, { lifecycle: 'closed' })] });
    const row = async (code: string) => (await screen.findByText(code)).closest('tr')!;
    expect(within(await row('ASG-000001')).getByText('Draft').className).toContain('text-warning');
    expect(within(await row('ASG-000002')).getByText('Published').className).toContain('text-success');
    expect(within(await row('ASG-000003')).getByText('Closed').className).toContain('text-fg-muted');
    expect(within(await row('ASG-000001')).getByText('Class 5 A')).toBeInTheDocument();
  });

  it('refuses a maximum score with three decimals before sending anything, and sends a valid one as a number', async () => {
    const server = mount('/assignments', { permissions: A, assignments: [assignment(1)] });
    await userEvent.click(await screen.findByRole('button', { name: 'Add assignment' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add assignment' });
    const max = within(sheet).getByLabelText('Maximum score');
    expect(max).toHaveAttribute('inputmode', 'decimal');
    await userEvent.type(max, '7.555');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Use at most 2 decimal places.')).toBeInTheDocument();
    expect(max).toHaveAttribute('aria-invalid', 'true');
    expect(server.calls.some((c) => c.method === 'POST' && c.path === '/assignments')).toBe(false);

    await userEvent.clear(max);
    await userEvent.type(max, '7.5');
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Fractions');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.calls.some((c) => c.method === 'POST' && c.path === '/assignments')).toBe(true));
    const post = server.calls.find((c) => c.method === 'POST' && c.path === '/assignments')!;
    expect(post.body).toMatchObject({ maxScore: 7.5, title: 'Fractions', lifecycle: 'draft', assignmentType: 'homework', allowLate: false });
  });

  it('sends an empty maximum score as null (work that is not scored)', async () => {
    expect(assignmentsDescriptor.toInput(blankValues(assignmentsDescriptor.fields)).maxScore).toBeNull();
    expect(assignmentsDescriptor.toForm(assignment(1, { maxScore: null })).maxScore).toBe('');
  });

  it('offers a teacher only their own class sections, in the form and in the filter', async () => {
    mount('/assignments', { permissions: A, scopes: { 'asg.assignments': ['class_section:cs1'] }, assignments: [assignment(1)] });
    await screen.findByText('ASG-000001');
    const filter = screen.getByRole('combobox', { name: 'Classes' });
    await waitFor(() => expect(optionTexts(filter)).toEqual(['All classes', 'Class 5 A (2026-27)']));
    await userEvent.click(screen.getByRole('button', { name: 'Add assignment' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add assignment' });
    const picker = within(sheet).getByLabelText('Class section *');
    await waitFor(() => expect(optionTexts(picker)).toContain('Class 5 A (2026-27)'));
    expect(optionTexts(picker)).not.toContain('Class 6 B (2026-27)');
  });

  it('offers every class section to a school-wide role', async () => {
    mount('/assignments', { permissions: A, scopes: { 'asg.assignments': ['tenant'] }, assignments: [assignment(1)] });
    await screen.findByText('ASG-000001');
    await waitFor(() => expect(optionTexts(screen.getByRole('combobox', { name: 'Classes' }))).toEqual(['All classes', 'Class 5 A (2026-27)', 'Class 6 B (2026-27)']));
  });

  it('shows no write controls to a view-only role, and no submissions link without that permission', async () => {
    mount('/assignments', { permissions: ['asg.assignments.view'], assignments: [assignment(1)] });
    await screen.findByText('ASG-000001');
    expect(screen.queryByRole('button', { name: 'Add assignment' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Submissions/ })).not.toBeInTheDocument();
  });

  it('links to the submissions of an assignment for someone who may see them', async () => {
    mount('/assignments', { permissions: ['asg.assignments.view', 'asg.assignment_submissions.view'], assignments: [assignment(1)] });
    expect(await screen.findByRole('link', { name: 'Submissions ASG-000001 Fractions worksheet 1' })).toHaveAttribute('href', '/assignment-submissions?q=ASG-000001');
  });

  it('is not available without the view permission', async () => {
    mount('/assignments', { permissions: ['asg.assignment_submissions.view'] });
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });

  it('has an empty state with the next step, for a teacher too', async () => {
    mount('/assignments', { permissions: A, scopes: { 'asg.assignments': ['class_section:cs1'] }, assignments: [] });
    expect(await screen.findByText(/No assignments yet/)).toHaveTextContent('Add assignment');
  });

  it('offers a retry when the list fails', async () => {
    mount('/assignments', { permissions: A, failList: true });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('assignment submissions screen', () => {
  it('flags late work and leaves work on time quiet', async () => {
    mount('/assignment-submissions', { permissions: S, submissions: [submission(1), submission(2, { late: true, submittedOn: '2026-07-10', stage: 'reviewed' })] });
    const late = (await screen.findByText('Student 2')).closest('tr')!;
    expect(within(late).getByText('Late (due 8 Jul 2026)').className).toContain('text-warning');
    expect(within(late).getByText('Reviewed').className).toContain('text-success');
    const onTime = screen.getByText('Student 1').closest('tr')!;
    expect(within(onTime).getByText('On time').className).toContain('text-fg-muted');
    expect(within(onTime).getByText('8.5')).toBeInTheDocument();
  });

  it('lists only late work when asked', async () => {
    const server = mount('/assignment-submissions', { permissions: S, submissions: [submission(1)] });
    await screen.findByText('Student 1');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Late only' }));
    await waitFor(() => expect(server.calls.some((c) => c.path.startsWith('/assignment-submissions?') && c.path.includes('late=true'))).toBe(true));
  });

  it('opens already searched for one assignment, from its row on the assignments screen', async () => {
    // CrudPage reads the hand-off search from the address bar itself
    window.history.replaceState({}, '', '/assignment-submissions?q=ASG-000001');
    const server = mount('/assignment-submissions?q=ASG-000001', { permissions: S, submissions: [submission(1)] });
    await screen.findByText('Student 1');
    window.history.replaceState({}, '', '/');
    expect(screen.getByRole('searchbox', { name: 'Search assignment submissions' })).toHaveValue('ASG-000001');
    expect(server.calls.some((c) => c.path.includes('q=ASG-000001'))).toBe(true);
  });

  it('refuses a score with three decimals or below zero before sending, and saves 9.25', async () => {
    const server = mount('/assignment-submissions', { permissions: S, submissions: [submission(1)] });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Student 1, ASG-000001' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit submission' });
    const scoreBox = within(sheet).getByLabelText('Score');
    expect(scoreBox).toHaveValue('8.5');
    for (const [typed, message] of [['8.125', 'Use at most 2 decimal places.'], ['-1', 'Enter 0 or more.'], ['eight', 'Enter a number, for example 8.5.']]) {
      await userEvent.clear(scoreBox);
      await userEvent.type(scoreBox, typed);
      await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
      expect(await within(sheet).findByText(message)).toBeInTheDocument();
    }
    expect(server.calls.some((c) => c.method === 'PUT')).toBe(false);
    await userEvent.clear(scoreBox);
    await userEvent.type(scoreBox, '9.25');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ obtainedScore: 9.25, assignmentId: 'a1', studentId: 'st1', stage: 'submitted' }));
  });

  it('shows no write controls to a view-only role', async () => {
    mount('/assignment-submissions', { permissions: ['asg.assignment_submissions.view'], submissions: [submission(1)] });
    await screen.findByText('Student 1');
    expect(screen.queryByRole('button', { name: 'Add submission' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
  });

  it('has an empty state with the next step, and is not available without the permission', async () => {
    mount('/assignment-submissions', { permissions: S, submissions: [] });
    expect(await screen.findByText(/No assignment submissions yet/)).toHaveTextContent('Add submission');
  });

  it('is not available without the view permission', async () => {
    mount('/assignment-submissions', { permissions: A });
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
  });
});

describe('asg screens registration', () => {
  it('registers both screens with the server ids, permissions, web paths, mobile routes and icons', () => {
    expect(registry.assignments).toMatchObject({ permission: 'asg.assignments.view', parity: 'Both', web: { path: '/assignments' }, mobile: { route: '/assignments' } });
    expect(registry.assignment_submissions).toMatchObject({ permission: 'asg.assignment_submissions.view', parity: 'Both', web: { path: '/assignment-submissions' }, mobile: { route: '/assignment-submissions' } });
    expect(NAV_ICONS.assignments).toBeDefined();
    expect(NAV_ICONS.assignment_submissions).toBeDefined();
  });

  it('sends exactly the form fields the contract takes', () => {
    for (const d of [assignmentsDescriptor, submissionsDescriptor] as const) {
      const keys = d.fields.map((f) => f.key).sort();
      expect(Object.keys(d.toInput(blankValues(d.fields))).sort()).toEqual(keys);
    }
    expect(Object.keys(assignmentsDescriptor.toForm(assignment(1))).sort()).toEqual(assignmentsDescriptor.fields.map((f) => f.key).sort());
    expect(Object.keys(submissionsDescriptor.toForm(submission(1))).sort()).toEqual(submissionsDescriptor.fields.map((f) => f.key).sort());
  });
});
