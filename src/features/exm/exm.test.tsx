import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

const perms = (r: string, actions = ['view', 'create', 'edit', 'delete']) => actions.map((a) => `exm.${r}.${a}`);
const page = (items: unknown[]) => ({ items, page: { number: 1, size: 25, total: items.length } });

const scales = [{ id: 'gs1', code: 'N9', name: 'Nine-point', description: null, bandCount: 1, status: 'active' }, { id: 'gs2', code: 'P', name: 'Primary', description: null, bandCount: 0, status: 'active' }];
const bands = [{ id: 'b1', scaleId: 'gs1', scaleName: 'Nine-point', grade: 'A1', minPercent: 9100, maxPercent: 10000, gradePoint: 10, color: null, remarks: 'Outstanding' }];
const options: Record<string, unknown[]> = {
  '/examination-types': [{ id: 'et1', code: 'UT', name: 'Unit test', weightage: 1000, description: null, status: 'active' }],
  '/academic-terms': [{ id: 't1', title: 'Term 1', yearName: '2026-27' }, { id: 't2', title: 'Term 1', yearName: '2027-28' }],
  '/classes': [{ id: 'c5', name: 'Class 5' }],
  '/sections': [{ id: 'sa', name: 'A' }],
  '/subjects': [{ id: 's1', name: 'Mathematics' }],
};

/** A fake of the contract: session, /me/access with the given permissions, and the EXM lists. Records every call. */
function mount(permissions: string[], at: string) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...h } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path: path + url.search, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access') {
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['exm', 'aca'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'grade_scales', label: 'Grade scales', order: 2 }] },
        mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      }, { 'X-Access-Version': '1' });
    }
    if (method === 'POST' && path !== '/auth/refresh') return json(201, { id: 'new', ...body });
    if (path === '/grade-scales') return json(200, page(scales));
    if (path === '/grade-scale-bands') return json(200, page(bands.filter((b) => !url.searchParams.get('scaleId') || b.scaleId === url.searchParams.get('scaleId'))));
    if (path === '/examinations') return json(200, page([]));
    if (options[path]) return json(200, page(options[path]!));
    return json(200, page([]));
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[at]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('grade scales and their bands', () => {
  it('a view-only user sees scales and a Bands link, but no add, edit or delete', async () => {
    mount(perms('grade_scales', ['view']), '/grade-scales');
    expect(await screen.findByText('Nine-point')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bands Nine-point' })).toHaveAttribute('href', '/grade-scales/bands?scaleId=gs1');
    expect(screen.queryByRole('button', { name: 'Add grade scale' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
  });

  it('the bands list is not available without the grade scale view permission', async () => {
    const calls = mount(perms('examinations'), '/grade-scales/bands?scaleId=gs1');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(calls.some((c) => c.path.startsWith('/grade-scale-bands'))).toBe(false);
  });

  it('a view-only user cannot add or change bands', async () => {
    mount(perms('grade_scales', ['view']), '/grade-scales/bands?scaleId=gs1');
    expect(await screen.findByText('Outstanding')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add band' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });

  it('opens the bands of one scale, adds a band to that scale and sends percent as basis points', async () => {
    const calls = mount(perms('grade_scales'), '/grade-scales');
    await userEvent.click(await screen.findByRole('link', { name: 'Bands Nine-point' }));
    expect(await screen.findByText('Outstanding')).toBeInTheDocument();
    expect(screen.getByText('91%')).toBeInTheDocument();
    // A fresh page: the bands' own sort and the scale filter, not the scales list's sort.
    expect(calls.some((c) => c.path.startsWith('/grade-scale-bands?') && c.path.includes('scaleId=gs1') && c.path.includes('sort=-minPercent'))).toBe(true);
    expect(calls.some((c) => c.path.startsWith('/grade-scale-bands?') && c.path.includes('sort=name'))).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Add band' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add band' });
    await waitFor(() => expect(within(sheet).getByLabelText('Grade scale *')).toHaveValue('gs1'));
    await userEvent.type(within(sheet).getByLabelText('Grade *'), 'A2');
    await userEvent.type(within(sheet).getByLabelText('From (%) *'), '81');
    await userEvent.type(within(sheet).getByLabelText('To (%) *'), '90.5');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toMatchObject({ path: '/grade-scale-bands', body: { scaleId: 'gs1', grade: 'A2', minPercent: 8100, maxPercent: 9050, gradePoint: null } });
  });
});

describe('examinations', () => {
  it('a user without create rights sees no Add button', async () => {
    mount(perms('examinations', ['view']), '/examinations');
    expect(await screen.findByText(/No examinations yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add examination' })).not.toBeInTheDocument();
  });

  it('offers terms with their year, takes times, and sends the picks', async () => {
    const calls = mount(perms('examinations'), '/examinations');
    await userEvent.click(await screen.findByRole('button', { name: 'Add examination' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add examination' });
    const term = within(sheet).getByLabelText('Term *');
    await within(term).findByRole('option', { name: 'Term 1 (2027-28)' });
    await userEvent.type(within(sheet).getByLabelText('Title *'), 'Maths UT1');
    await userEvent.selectOptions(within(sheet).getByLabelText('Examination type *'), await within(sheet).findByRole('option', { name: 'Unit test (UT)' }));
    await userEvent.selectOptions(term, 't2');
    await userEvent.selectOptions(within(sheet).getByLabelText('Class *'), await within(sheet).findByRole('option', { name: 'Class 5' }));
    await userEvent.selectOptions(within(sheet).getByLabelText('Section *'), await within(sheet).findByRole('option', { name: 'A' }));
    await userEvent.selectOptions(within(sheet).getByLabelText('Subject *'), await within(sheet).findByRole('option', { name: 'Mathematics' }));
    await userEvent.type(within(sheet).getByLabelText('Date *'), '2026-12-04');
    const start = within(sheet).getByLabelText('Starts at');
    expect(start).toHaveAttribute('type', 'time');
    await userEvent.type(start, '09:30');
    await userEvent.type(within(sheet).getByLabelText('Maximum marks *'), '25');
    await userEvent.type(within(sheet).getByLabelText('Passing marks *'), '9');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'))).toMatchObject({
      path: '/examinations',
      body: { title: 'Maths UT1', examinationTypeId: 'et1', termId: 't2', classId: 'c5', sectionId: 'sa', subjectId: 's1', teacherId: null, examDate: '2026-12-04', startTime: '09:30', endTime: null, maxMarks: 25, passingMarks: 9 },
    });
  });
});
