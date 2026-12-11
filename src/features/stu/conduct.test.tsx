import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { allowedActions, blankConductForm, buildBody, buildListQuery, formFromRecord, readFailure, validateConductForm, type ConductRecord } from './conduct';

const VIEW = ['stu.student_conduct.view'];
const ALL = [...VIEW, 'stu.student_conduct.create', 'stu.student_conduct.edit', 'stu.student_conduct.delete', 'stu.students.view'];

function rec(id: string, over: Partial<ConductRecord> = {}): ConductRecord {
  return {
    id, studentId: `s-${id}`, registrationCode: `R-000${id}`, studentName: `Child ${id}`, kind: 'misconduct', category: 'Late to class', severity: 'minor', happenedOn: '2026-11-10',
    description: 'Came in after the bell.', actionTaken: 'Spoke to the student.', familyInformed: false, createdAt: '2026-11-10T04:00:00Z', updatedAt: '2026-11-10T04:00:00Z', ...over,
  };
}
const A = rec('1');
const B = rec('2', { kind: 'merit', severity: 'major', category: null, description: null, actionTaken: null, familyInformed: true });
const ROWS = [A, B];

type Call = { method: string; path: string; body?: Record<string, unknown>; cache?: RequestCache };
type Handler = (path: string, method: string, body: Record<string, unknown> | undefined, url: URL) => { status: number; body?: unknown } | undefined;

function mount(path: string, permissions: string[], handler: Handler = () => undefined, rows: ConductRecord[] = ROWS) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => (status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } }));
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path: p + url.search, body, cache: init?.cache });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['stu'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'student_conduct', label: 'Student conduct', order: 44 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    const custom = handler(p, method, body, url);
    if (custom) return json(custom.status, custom.body);
    if (p === '/student-conduct-records' && method === 'GET') return json(200, { items: rows, page: { number: 1, size: 25, total: rows.length } });
    if (p === '/students') return json(200, { items: [{ id: 'st1', registrationCode: 'R-0100', fullName: 'Asha Rao', status: 'active', currentClassName: 'Class 5', currentSectionName: 'A' }], page: { number: 1, size: 20, total: 1 } });
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

afterEach(() => vi.restoreAllMocks());

const isCreate = (c: Call) => c.method === 'POST' && c.path === '/student-conduct-records';
const isPut = (c: Call) => c.method === 'PUT' && c.path === '/student-conduct-records/1';

describe('the conduct screen is registered', () => {
  it('has a web path, an icon and the permission the server uses', () => {
    expect(registry.student_conduct).toMatchObject({ module: 'stu', permission: 'stu.student_conduct.view', parity: 'Companion', web: { path: '/student-conduct' } });
    expect(NAV_ICONS.student_conduct).toBeDefined();
  });
});

describe('the rules that need no screen', () => {
  it('offers edit and delete only to those who hold the permission', () => {
    expect(allowedActions({ view: true, edit: true, delete: true })).toEqual(['view', 'edit', 'delete']);
    expect(allowedActions({ view: true, edit: false, delete: false })).toEqual(['view']);
    expect(allowedActions({ view: false, edit: true, delete: true })).toEqual([]);
  });

  it('checks the form: required fields, no future date, text limits', () => {
    const now = new Date('2026-11-20T06:00:00Z');
    const ok = { ...blankConductForm(now), studentId: 's1', kind: 'merit' as const, severity: 'minor' as const };
    expect(validateConductForm(ok, now)).toEqual({});
    expect(Object.keys(validateConductForm(blankConductForm(now), now)).sort()).toEqual(['kind', 'severity', 'studentId']);
    expect(validateConductForm({ ...ok, happenedOn: '2026-11-21' }, now).happenedOn).toMatch(/future/);
    expect(validateConductForm({ ...ok, happenedOn: '' }, now).happenedOn).toBeDefined();
    expect(validateConductForm({ ...ok, category: 'x'.repeat(101) }, now).category).toBeDefined();
    expect(validateConductForm({ ...ok, category: 'x'.repeat(100), description: 'x'.repeat(2000), actionTaken: 'x'.repeat(1000) }, now)).toEqual({});
    expect(validateConductForm({ ...ok, description: 'x'.repeat(2001) }, now).description).toBeDefined();
    expect(validateConductForm({ ...ok, actionTaken: 'x'.repeat(1001) }, now).actionTaken).toBeDefined();
  });

  it('sends blank optional text as null and trims the rest', () => {
    const f = { ...blankConductForm(), studentId: 's1', kind: 'merit' as const, severity: 'major' as const, category: '  ', description: ' Won  ', happenedOn: '2026-11-01', familyInformed: true };
    expect(buildBody(f)).toEqual({ studentId: 's1', kind: 'merit', category: null, severity: 'major', happenedOn: '2026-11-01', description: 'Won', actionTaken: null, familyInformed: true });
    expect(formFromRecord(B)).toMatchObject({ category: '', description: '', actionTaken: '', familyInformed: true });
  });

  it('builds the list query without empty filters', () => {
    expect(buildListQuery({ page: 2 })).toBe('page=2&pageSize=25');
    expect(buildListQuery({ kind: 'merit', severity: 'major', studentId: 'x', search: ' Asha ', sort: '-happenedOn' })).toBe('page=1&pageSize=25&sort=-happenedOn&q=Asha&studentId=x&kind=merit&severity=major');
  });

  it('reads the server’s problem into plain words', async () => {
    const e = await readFailure(new Response(JSON.stringify({ code: 'validation_failed', errors: [{ field: 'happenedOn', message: 'Not in the future.' }, { field: 'happenedOn', message: 'again' }] }), { status: 400 }));
    expect(e.fields).toEqual({ happenedOn: 'Not in the future.' });
    expect((await readFailure(new Response('{}', { status: 404 }))).message).toMatch(/no longer exists/);
    expect((await readFailure(new Response('{}', { status: 403 }))).message).toMatch(/permission/);
  });
});

describe('the list', () => {
  it('shows each record, never caches the request, and offers every action to an editor', async () => {
    const calls = mount('/student-conduct', ALL);
    await screen.findByText('Child 1');
    expect(screen.getByRole('heading', { name: 'Student conduct' })).toBeInTheDocument();
    expect(screen.getAllByText('Merit').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Misconduct').length).toBeGreaterThan(0);
    expect(screen.getByText('Came in after the bell.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add conduct record' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit conduct record of Child 1 (R-0001)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete conduct record of Child 2 (R-0002)' })).toBeInTheDocument();
    expect(calls.find((c) => c.path.startsWith('/student-conduct-records'))!.cache).toBe('no-store');
  });

  it('hides add, edit and delete from a view-only person', async () => {
    mount('/student-conduct', VIEW);
    await screen.findByText('Child 1');
    expect(screen.queryByRole('button', { name: 'Add conduct record' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) conduct record/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^View conduct record of / })).toHaveLength(2);
  });

  it('hides delete from someone who can edit but not delete', async () => {
    mount('/student-conduct', [...VIEW, 'stu.student_conduct.edit']);
    await screen.findByText('Child 1');
    expect(screen.getAllByRole('button', { name: /^Edit conduct record/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Delete conduct record/ })).toBeNull();
  });

  it('shows the screen as unavailable to someone without the view permission', async () => {
    mount('/student-conduct', ['stu.students.view']);
    expect(await screen.findByText('Not available')).toBeInTheDocument();
  });

  it('asks the server for the filters, the search and the sort the person chose', async () => {
    const calls = mount('/student-conduct', ALL);
    await screen.findByText('Child 1');
    expect(calls.find((c) => c.path.startsWith('/student-conduct-records'))!.path).toContain('sort=-happenedOn');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Kind' }), 'merit');
    await waitFor(() => expect(calls.some((c) => c.path.includes('kind=merit'))).toBe(true));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Severity' }), 'major');
    await waitFor(() => expect(calls.some((c) => c.path.includes('kind=merit') && c.path.includes('severity=major'))).toBe(true));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search conduct records' }), 'Asha');
    await waitFor(() => expect(calls.some((c) => c.path.includes('q=Asha'))).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Student' }));
    await waitFor(() => expect(calls.some((c) => c.path.includes('sort=studentName'))).toBe(true));
  });

  it('says so when there are no records, and when a filter matches none', async () => {
    mount('/student-conduct', ALL, undefined, []);
    expect(await screen.findByText(/No conduct records yet\./)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Kind' }), 'merit');
    expect(await screen.findByText('No conduct records match these filters.')).toBeInTheDocument();
  });

  it('shows an error with a way to try again', async () => {
    let fail = true;
    mount('/student-conduct', ALL, (p, m) => (p === '/student-conduct-records' && m === 'GET' && fail ? { status: 500, body: { detail: 'The list could not be loaded.' } } : undefined));
    expect(await screen.findByRole('alert')).toHaveTextContent('The list could not be loaded.');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Child 1')).toBeInTheDocument();
  });

  it('opens the detail with the full text', async () => {
    mount('/student-conduct', ALL);
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'View conduct record of Child 1 (R-0001)' }));
    const d = within(await screen.findByTestId('conduct-detail'));
    expect(d.getByText('Spoke to the student.')).toBeInTheDocument();
    expect(d.getByText('Not yet')).toBeInTheDocument();
    expect(d.getByText('Late to class')).toBeInTheDocument();
  });
});

describe('adding a record', () => {
  async function openSheet() {
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'Add conduct record' }));
    return within(await screen.findByRole('dialog', { name: 'Add conduct record' }));
  }
  async function chooseStudent(sheet: ReturnType<typeof within>) {
    const results = sheet.getByRole('combobox', { name: 'Student results' });
    await waitFor(() => expect(within(results).getByRole('option', { name: /Asha Rao \(R-0100\)/ })).toBeInTheDocument());
    await userEvent.selectOptions(results, 'st1');
  }

  it('does not send until the required fields are filled', async () => {
    const calls = mount('/student-conduct', ALL);
    const sheet = await openSheet();
    await userEvent.click(sheet.getByRole('button', { name: 'Add record' }));
    expect(await sheet.findByText('Choose the student.')).toBeInTheDocument();
    expect(sheet.getByText('Choose merit or misconduct.')).toBeInTheDocument();
    expect(sheet.getByText('Choose how serious it was.')).toBeInTheDocument();
    expect(calls.some(isCreate)).toBe(false);
  });

  it('refuses a future date and a description over 2000 characters', async () => {
    const calls = mount('/student-conduct', ALL);
    const sheet = await openSheet();
    await chooseStudent(sheet);
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Kind *' }), 'merit');
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Severity *' }), 'minor');
    await userEvent.clear(sheet.getByLabelText('Happened on *'));
    await userEvent.type(sheet.getByLabelText('Happened on *'), '2099-01-05');
    await userEvent.click(sheet.getByLabelText('What happened'));
    await userEvent.paste('x'.repeat(2001));
    expect(sheet.getByText('2001/2000')).toBeInTheDocument();
    await userEvent.click(sheet.getByRole('button', { name: 'Add record' }));
    expect(await sheet.findByText('The date cannot be in the future.')).toBeInTheDocument();
    expect(sheet.getByText('Keep the description within 2000 characters.')).toBeInTheDocument();
    expect(calls.some(isCreate)).toBe(false);
  });

  it('sends the record and closes the sheet', async () => {
    const calls = mount('/student-conduct', ALL, (p, m) => (p === '/student-conduct-records' && m === 'POST' ? { status: 201, body: rec('9') } : undefined));
    const sheet = await openSheet();
    await chooseStudent(sheet);
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Kind *' }), 'merit');
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Severity *' }), 'major');
    await userEvent.type(sheet.getByLabelText('Category'), 'Sports');
    await userEvent.click(sheet.getByRole('checkbox', { name: 'The family has been told' }));
    await userEvent.click(sheet.getByRole('button', { name: 'Add record' }));
    await waitFor(() => expect(calls.some(isCreate)).toBe(true));
    expect(calls.find(isCreate)!.body).toMatchObject({ studentId: 'st1', kind: 'merit', severity: 'major', category: 'Sports', description: null, actionTaken: null, familyInformed: true });
    expect(calls.find(isCreate)!.body!.happenedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add conduct record' })).toBeNull());
  });

  it('puts the server’s field problems on their fields and keeps the form open', async () => {
    mount('/student-conduct', ALL, (p, m) => (p === '/student-conduct-records' && m === 'POST' ? { status: 400, body: { code: 'validation_failed', errors: [{ field: 'happenedOn', message: 'Not before the admission date.' }] } } : undefined));
    const sheet = await openSheet();
    await chooseStudent(sheet);
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Kind *' }), 'merit');
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Severity *' }), 'minor');
    await userEvent.click(sheet.getByRole('button', { name: 'Add record' }));
    expect(await sheet.findByText('Not before the admission date.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Add conduct record' })).toBeInTheDocument();
  });

  it('tells someone who cannot view students why they cannot pick one', async () => {
    mount('/student-conduct', [...VIEW, 'stu.student_conduct.create']);
    const sheet = await openSheet();
    expect(sheet.getByText(/You need permission to view students/)).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: 'Add record' })).toBeDisabled();
  });
});

describe('editing and deleting', () => {
  it('replaces every field and keeps the student fixed', async () => {
    const calls = mount('/student-conduct', ALL, (p, m) => (p === '/student-conduct-records/1' && m === 'PUT' ? { status: 200, body: { ...A, severity: 'major' } } : undefined));
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'Edit conduct record of Child 1 (R-0001)' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Edit conduct record' }));
    expect(sheet.getByTestId('fixed-student')).toHaveTextContent('Child 1');
    expect(sheet.queryByRole('combobox', { name: 'Student results' })).toBeNull();
    await userEvent.selectOptions(sheet.getByRole('combobox', { name: 'Severity *' }), 'major');
    await userEvent.click(sheet.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some(isPut)).toBe(true));
    expect(calls.find(isPut)!.body).toEqual({ studentId: 's-1', kind: 'misconduct', category: 'Late to class', severity: 'major', happenedOn: '2026-11-10', description: 'Came in after the bell.', actionTaken: 'Spoke to the student.', familyInformed: false });
  });

  it('validates on edit too: clearing the date is refused', async () => {
    const calls = mount('/student-conduct', ALL);
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'Edit conduct record of Child 1 (R-0001)' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Edit conduct record' }));
    await userEvent.clear(sheet.getByLabelText('Happened on *'));
    await userEvent.click(sheet.getByRole('button', { name: 'Save' }));
    expect(await sheet.findByText('Enter the day it happened.')).toBeInTheDocument();
    expect(calls.some(isPut)).toBe(false);
  });

  it('asks before deleting, deletes, and reloads', async () => {
    const calls = mount('/student-conduct', ALL, (p, m) => (p === '/student-conduct-records/1' && m === 'DELETE' ? { status: 204 } : undefined));
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'Delete conduct record of Child 1 (R-0001)' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(dialog.getByRole('button', { name: 'Delete record' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/student-conduct-records/1')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(calls.filter((c) => c.method === 'GET' && c.path.startsWith('/student-conduct-records')).length).toBeGreaterThan(1);
  });

  it('keeps the record when the person chooses Keep it', async () => {
    const calls = mount('/student-conduct', ALL);
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'Delete conduct record of Child 1 (R-0001)' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('shows why a delete failed and leaves the dialog open', async () => {
    mount('/student-conduct', ALL, (p, m) => (p === '/student-conduct-records/1' && m === 'DELETE' ? { status: 403, body: { code: 'read_only_visit' } } : undefined));
    await screen.findByText('Child 1');
    await userEvent.click(screen.getByRole('button', { name: 'Delete conduct record of Child 1 (R-0001)' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Delete record' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('read-only support visit');
  });
});
