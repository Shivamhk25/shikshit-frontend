import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { ShellApp } from '../../shell/ShellApp';
import { createWebSession } from '../../shell/web-session';
import { buildCorrection, buildSave, checkReason, chunk, correctionNote, isChanged, itemProblems, parseMarks, type EntranceResult, type ResultSheet } from './results';

const VIEW = ['exm.entrance_exam_results.view'];
const CREATE = [...VIEW, 'exm.entrance_exam_results.create'];
const ALL = [...CREATE, 'exm.entrance_exam_results.edit'];

const res = (n: number, over: Partial<EntranceResult> = {}): EntranceResult => ({
  registrationId: `r${n}`, entranceExamId: 'ee1', rollNumber: n, applicationNumber: `REG-00004${n}`, applicantName: `Applicant ${n}`, className: 'Class 6', absent: false, marks: 60, rank: n, outcome: 'qualified',
  qualified: true, correctionCount: 0, lastCorrectedAt: null, ...over,
});
const ROWS = [res(1), res(2, { marks: 20, outcome: 'not_qualified', qualified: false, correctionCount: 2, lastCorrectedAt: '2026-12-10T09:00:00Z' }), res(3, { absent: null, marks: null, rank: null, outcome: 'pending', qualified: false })];
const sheet = (over: Partial<ResultSheet> = {}): ResultSheet => ({
  entranceExamId: 'ee1', code: 'EEX-000001', title: 'Class 6 test', maxMarks: 100, passingMarks: 32.5, published: false, publishedAt: null, candidates: 3, pending: 1, absent: 0, qualified: 1, notQualified: 1, ...over,
});
const PUBLISHED = sheet({ published: true, publishedAt: '2026-12-09T09:00:00Z', pending: 0 });

type Call = { method: string; path: string; body?: Record<string, unknown> };
type Handler = (path: string, method: string, body?: Record<string, unknown>) => { status: number; body?: unknown } | undefined;

function mount(permissions: string[], opts: { sheet?: ResultSheet; rows?: EntranceResult[]; handler?: Handler; path?: string } = {}) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path: p + url.search, body });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['exm'], }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'entrance_exam_results', label: 'Entrance exam results', order: 53 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    const custom = opts.handler?.(p, method, body);
    if (custom) return json(custom.status, custom.body);
    if (p === '/entrance-exams') return json(200, { items: [{ id: 'ee1', code: 'EEX-000001', title: 'Class 6 test' }], page: { number: 1, size: 200, total: 1 } });
    if (p.startsWith('/entrance-exam-result-sheets/')) return json(200, opts.sheet ?? sheet());
    if (p === '/entrance-exam-results' && method === 'GET') {
      const rows = opts.rows ?? ROWS;
      return json(200, { items: rows, page: { number: 1, size: 50, total: rows.length } });
    }
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[opts.path ?? '/entrance-exam-results?entranceExamId=ee1']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

afterEach(() => vi.restoreAllMocks());

describe('the screen is registered', () => {
  it('is Web-only with the view permission and no phone route', () => {
    expect(registry.entrance_exam_results).toMatchObject({ module: 'exm', permission: 'exm.entrance_exam_results.view', parity: 'Web-only', web: { path: '/entrance-exam-results' } });
    expect(registry.entrance_exam_results.mobile).toBeUndefined();
    expect(NAV_ICONS.entrance_exam_results).toBeDefined();
  });
});

describe('marks, saving and corrections as pure rules', () => {
  it('accepts 0 up to the maximum with at most two decimals', () => {
    expect(parseMarks('72.5', 100)).toEqual({ marks: 72.5 });
    expect(parseMarks('0', 100)).toEqual({ marks: 0 });
    expect(parseMarks('100', 100)).toEqual({ marks: 100 });
    for (const bad of ['', ' ', '100.01', '101', '-1', '1.234', 'abc', '1,5']) expect(parseMarks(bad, 100)).toHaveProperty('error');
  });
  it('builds entries, sends absent candidates without marks, and withholds everything while any row is invalid', () => {
    const ok = buildSave({ a: { absent: true, marks: '' }, b: { absent: false, marks: '40' } }, 100);
    expect(ok.errors).toEqual({});
    expect(ok.entries).toEqual([{ registrationId: 'a', absent: true }, { registrationId: 'b', absent: false, marks: 40 }]);
    expect(buildSave({ b: { absent: false, marks: '' } }, 100).errors.b).toMatch(/Enter the marks/);
  });
  it('splits a save into calls of at most 200', () => {
    expect(chunk(Array.from({ length: 450 }, (_, i) => i)).map((c) => c.length)).toEqual([200, 200, 50]);
    expect(chunk([])).toEqual([]);
  });
  it('treats a draft equal to the saved value as no change', () => {
    expect(isChanged(res(1), { absent: false, marks: '60' })).toBe(false);
    expect(isChanged(res(1), { absent: false, marks: '61' })).toBe(true);
    expect(isChanged(res(1), { absent: true, marks: '' })).toBe(true);
    expect(isChanged(res(3, { absent: null, marks: null }), { absent: false, marks: '' })).toBe(true);
  });
  it('maps the server refusals to the candidate they name', () => {
    const sent = [{ registrationId: 'a', absent: false, marks: 1 }, { registrationId: 'b', absent: false, marks: 2 }];
    const m = itemProblems([{ field: 'items[1].registrationId', code: 'not_a_candidate', message: 'x' }, { field: 'items[0].marks', code: 'too_high', message: 'More than the maximum.' }, { field: 'items[9].marks', code: 'x', message: 'y' }], sent);
    expect(m.a).toBe('More than the maximum.');
    expect(m.b).toMatch(/Not a registered candidate/);
    expect(Object.keys(m)).toEqual(['b', 'a']);
  });
  it('needs a reason of 5 to 500 characters, counted after trimming', () => {
    expect(checkReason('   ab  ')).toMatch(/at least 5/);
    expect(checkReason('12345')).toBe('');
    expect(checkReason('x'.repeat(500))).toBe('');
    expect(checkReason('x'.repeat(501))).toMatch(/500/);
    expect(buildCorrection({ absent: false, marks: '50' }, 'abcd', 100)).toEqual({ errors: { reason: expect.any(String) } });
    expect(buildCorrection({ absent: true, marks: '' }, ' Was present ', 100)).toEqual({ body: { absent: true, reason: 'Was present' } });
    expect(buildCorrection({ absent: false, marks: '55.5' }, 'Re-marked paper', 100)).toEqual({ body: { absent: false, marks: 55.5, reason: 'Re-marked paper' } });
  });
  it('says how often a result was corrected', () => {
    const d = (iso: string | null) => iso ?? '';
    expect(correctionNote({ correctionCount: 0, lastCorrectedAt: null }, d)).toBe('');
    expect(correctionNote({ correctionCount: 1, lastCorrectedAt: null }, d)).toBe('Corrected once');
    expect(correctionNote({ correctionCount: 3, lastCorrectedAt: 'D' }, d)).toBe('Corrected 3 times, last on D');
  });
});

describe('permissions hide controls', () => {
  it('view only: candidates, summary, rank and outcome are shown; no inputs, save, publish or correct', async () => {
    mount(VIEW);
    expect(await screen.findByText('Applicant 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Results summary')).toHaveTextContent('Candidates3');
    expect(screen.getByText('Qualified', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Marks for Applicant 1')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish results' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Correct the result/ })).toBeNull();
  });
  it('create: inputs and save, but no publish', async () => {
    mount(CREATE);
    expect(await screen.findByLabelText('Marks for Applicant 1')).toHaveValue('60');
    expect(screen.getByRole('button', { name: 'Save results' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Publish results' })).toBeNull();
  });
  it('edit without create: publish, but no inputs', async () => {
    mount([...VIEW, 'exm.entrance_exam_results.edit']);
    expect(await screen.findByText('Applicant 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish results' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Marks for Applicant 1')).toBeNull();
  });
});

describe('entering and saving results', () => {
  it('sends only the changed rows, shows the count, and clears the changes after the save', async () => {
    const user = userEvent.setup();
    const calls = mount(CREATE, { handler: (p, m) => (m === 'PUT' && p === '/entrance-exam-results' ? { status: 200, body: sheet() } : undefined) });
    const marks = await screen.findByLabelText('Marks for Applicant 3');
    await user.type(marks, '45.5');
    await user.click(screen.getByLabelText('Absent: Applicant 2'));
    expect(screen.getByLabelText('Marks for Applicant 2')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save 2 results' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put.body!.entranceExamId).toBe('ee1');
    expect(put.body!.items).toEqual(expect.arrayContaining([{ registrationId: 'r2', absent: true }, { registrationId: 'r3', absent: false, marks: 45.5 }]));
    expect(put.body!.items).toHaveLength(2);
    expect(await screen.findByRole('button', { name: 'Save results' })).toBeDisabled();
  });
  it('refuses marks above the maximum on the row without calling the server', async () => {
    const user = userEvent.setup();
    const calls = mount(CREATE);
    await user.type(await screen.findByLabelText('Marks for Applicant 3'), '101');
    await user.click(screen.getByRole('button', { name: 'Save 1 result' }));
    expect(await screen.findByText('Marks cannot be more than 100.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });
  it('shows the server refusal on the row it names and keeps what was typed', async () => {
    const user = userEvent.setup();
    mount(CREATE, {
      handler: (p, m) => (m === 'PUT' && p === '/entrance-exam-results' ? { status: 400, body: { code: 'validation_failed', detail: 'Check.', errors: [{ field: 'items[0].marks', code: 'too_many_decimals', message: 'Use at most two decimals.' }] } } : undefined),
    });
    const input = await screen.findByLabelText('Marks for Applicant 3');
    await user.type(input, '50');
    await user.click(screen.getByRole('button', { name: 'Save 1 result' }));
    expect(await screen.findByText('Use at most two decimals.')).toBeInTheDocument();
    expect(input).toHaveValue('50');
  });
  it('saves many changed rows in one call (the split into 200 is covered above)', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 50 }, (_, i) => res(i + 1, { absent: null, marks: null, rank: null, outcome: 'pending', qualified: false }));
    const calls = mount(CREATE, { rows: many, handler: (p, m) => (m === 'PUT' ? { status: 200, body: sheet() } : undefined) });
    await screen.findByLabelText('Marks for Applicant 1');
    for (const r of many) await user.click(screen.getByLabelText(`Absent: ${r.applicantName}`));
    await user.click(screen.getByRole('button', { name: 'Save 50 results' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1));
    expect((calls.find((c) => c.method === 'PUT')!.body!.items as unknown[]).length).toBe(50);
  });
});

describe('publishing', () => {
  it('explains what publishing does and refuses while candidates have no result, offering to show them', async () => {
    const user = userEvent.setup();
    const calls = mount(ALL, {
      handler: (p, m) => (m === 'POST' && p.endsWith('/publish') ? { status: 409, body: { code: 'results_incomplete', detail: 'x' } } : undefined),
    });
    await user.click(await screen.findByRole('button', { name: 'Publish results' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/freezes the maximum marks \(100\)/)).toBeInTheDocument();
    expect(within(dialog).getByText(/1 candidate has no result yet/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Publish results' }));
    expect(await within(dialog).findByText(/Some registered candidates have no result yet/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Show candidates with no result' }));
    await waitFor(() => expect(calls.some((c) => c.path.includes('outcome=pending'))).toBe(true));
  });
  it('is blocked while there are unsaved changes', async () => {
    const user = userEvent.setup();
    mount(ALL);
    await user.type(await screen.findByLabelText('Marks for Applicant 3'), '10');
    expect(screen.getByRole('button', { name: 'Publish results' })).toBeDisabled();
  });
  it('after a successful publish the sheet turns read-only', async () => {
    const user = userEvent.setup();
    mount(ALL, { handler: (p, m) => (m === 'POST' && p.endsWith('/publish') ? { status: 200, body: PUBLISHED } : undefined) });
    await user.click(await screen.findByRole('button', { name: 'Publish results' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Publish results' }));
    expect(await screen.findByText(/published and read-only/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Marks for Applicant 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish results' })).toBeNull();
  });
});

describe('a published sheet', () => {
  it('is read-only: no inputs or save, a Correct button per row with the correction note', async () => {
    mount(ALL, { sheet: PUBLISHED });
    expect(await screen.findByText(/published and read-only/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Marks for Applicant 1')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Correct the result of/ })).toHaveLength(3);
    expect(screen.getByText(/Corrected 2 times, last on 10 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText(/kept as at publishing/)).toBeInTheDocument();
  });
  it('without the edit permission there is no Correct button', async () => {
    mount(CREATE, { sheet: PUBLISHED });
    expect(await screen.findByText(/published and read-only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Correct the result of/ })).toBeNull();
  });
  it('a correction needs a reason of at least 5 characters, then is sent with it', async () => {
    const user = userEvent.setup();
    const calls = mount(ALL, { sheet: PUBLISHED, handler: (p, m) => (m === 'POST' && p.endsWith('/correct') ? { status: 200, body: res(1, { marks: 70 }) } : undefined) });
    await user.click(await screen.findByRole('button', { name: 'Correct the result of Applicant 1' }));
    const dialog = await screen.findByRole('alertdialog');
    const marks = within(dialog).getByLabelText(/Marks/);
    await user.clear(marks);
    await user.type(marks, '70');
    await user.type(within(dialog).getByLabelText(/Reason/), 'abc');
    await user.click(within(dialog).getByRole('button', { name: 'Save correction' }));
    expect(await within(dialog).findByText(/at least 5 characters/, { selector: 'p' })).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/correct'))).toBe(false);
    await user.type(within(dialog).getByLabelText(/Reason/), 'de re-marked');
    await user.click(within(dialog).getByRole('button', { name: 'Save correction' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/entrance-exam-results/r1/correct')).toBe(true));
    expect(calls.find((c) => c.path.endsWith('/correct'))!.body).toEqual({ absent: false, marks: 70, reason: 'abcde re-marked' });
  });
  it('shows the server refusal of an unchanged correction in the dialog', async () => {
    const user = userEvent.setup();
    mount(ALL, { sheet: PUBLISHED, handler: (p, m) => (m === 'POST' && p.endsWith('/correct') ? { status: 400, body: { code: 'unchanged', detail: 'x' } } : undefined) });
    await user.click(await screen.findByRole('button', { name: 'Correct the result of Applicant 1' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.type(within(dialog).getByLabelText(/Reason/), 'Checked again');
    await user.click(within(dialog).getByRole('button', { name: 'Save correction' }));
    expect(await within(dialog).findByText(/Nothing was changed/)).toBeInTheDocument();
  });
});

describe('states', () => {
  it('asks for an exam first', async () => {
    mount(ALL, { path: '/entrance-exam-results' });
    expect(await screen.findByText(/Choose an entrance exam/, { selector: 'p' })).toBeInTheDocument();
  });
  it('shows the empty state when nobody is registered', async () => {
    mount(ALL, { rows: [], sheet: sheet({ candidates: 0, pending: 0, qualified: 0, notQualified: 0 }) });
    expect(await screen.findByText(/Nobody is registered for this exam yet/)).toBeInTheDocument();
  });
  it('shows an error with Try again when the candidates cannot be loaded', async () => {
    const user = userEvent.setup();
    let fail = true;
    mount(ALL, { handler: (p, m) => (fail && m === 'GET' && p === '/entrance-exam-results' ? { status: 500, body: { code: 'internal', detail: 'The results could not be loaded.' } } : undefined) });
    expect(await screen.findByText('The results could not be loaded.')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Applicant 1')).toBeInTheDocument();
  });
  it('shows the exam list error', async () => {
    mount(ALL, { handler: (p) => (p === '/entrance-exams' ? { status: 500, body: { code: 'internal', detail: 'The exams could not be loaded.' } } : undefined) });
    expect(await screen.findByText('The exams could not be loaded.')).toBeInTheDocument();
  });
  it('shows not permitted when the server refuses (a class-section grant is not enough)', async () => {
    mount(VIEW, { handler: (p) => (p.startsWith('/entrance-exam-result') ? { status: 403, body: { code: 'forbidden', detail: 'no' } } : undefined) });
    expect((await screen.findAllByText('Not permitted')).length).toBeGreaterThan(0);
  });
  it('filters by outcome and searches on the server', async () => {
    const user = userEvent.setup();
    const calls = mount(ALL);
    await screen.findByText('Applicant 1');
    await user.selectOptions(screen.getByLabelText('Outcome'), 'qualified');
    await waitFor(() => expect(calls.some((c) => c.path.includes('outcome=qualified'))).toBe(true));
    await user.type(screen.getByLabelText('Search candidates'), 'Diya');
    await waitFor(() => expect(calls.some((c) => c.path.includes('q=Diya'))).toBe(true));
  });
});
