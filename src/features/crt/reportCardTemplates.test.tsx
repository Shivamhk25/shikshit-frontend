import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { ResourcePage } from '../aca/ResourcePage';
import { AccessProvider } from '../../shell/AccessProvider';
import { AuthProvider } from '../../shell/AuthProvider';
import { NAV_ICONS } from '../../shell/navIcons';
import { RequirePermission } from '../../shell/pages';
import { registry } from '../../shell/registry';
import { createWebSession } from '../../shell/web-session';
import { moveItem, readSigners, readTerms } from './reportCardOptions';
import { reportCardTemplatesDescriptor, type ReportCardTemplate } from './reportCardTemplates';

const ALL = ['view', 'create', 'edit', 'delete'].map((a) => `crt.report_card_templates.${a}`);

const tpl = (over: Partial<ReportCardTemplate> = {}): ReportCardTemplate => ({
  id: 'r1', code: 'T1-6', title: 'Term 1 report card', classId: 'c6', classCode: 'VI', termIds: ['t1'], termCodes: ['T1'],
  showAttendance: true, showGradeLegend: false, showStudentPhoto: true, showBoardLogo: false, signatures: ['principal', 'class_teacher'],
  classTeacherBlankLine: true, printDigitalSignatures: false, footerNote: null, description: null, marksHeading: 'Scholastic areas',
  coScholasticHeading: null, nonScholasticHeading: null, status: 'active', ...over,
});
const terms = [
  { id: 't1', yearId: 'y1', yearName: '2026-27', code: 'T1', title: 'Term 1' },
  { id: 't2', yearId: 'y1', yearName: '2026-27', code: 'T2', title: 'Term 2' },
  { id: 't9', yearId: 'y0', yearName: '2025-26', code: 'T2', title: 'Term 2 (old)' },
];
const signers = [
  { code: 'class_teacher', label: 'Class teacher' },
  { code: 'principal', label: 'Principal' },
  { code: 'parent', label: 'Parent or guardian' },
  { code: 'exam_controller', label: 'Examination controller' },
];

type Fail = { status: number; body: unknown };
interface Opts { modules?: string[]; rows?: unknown[]; writeFails?: Fail; signersFail?: boolean }
const fieldError = (code: string, field: string, message: string): Fail => ({ status: 400, body: { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field, code, message }] } });

function mount(ui: React.ReactNode, permissions: string[], opts: Opts = {}) {
  const calls: { method: string; path: string; query: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const page = (items: unknown[]) => ({ items, page: { number: 1, size: 25, total: items.length } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
    calls.push({ method, path, query: url.search, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access') {
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: opts.modules ?? ['crt'] }, permissions,
        scopes: {}, fieldMasks: {}, workspace: { home: 'x', navigation: [] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    }
    if (path === '/classes') return json(200, page([{ id: 'c6', code: 'VI', name: 'Class 6' }, { id: 'c7', code: 'VII', name: 'Class 7' }]));
    if (path === '/academic-terms') return json(200, page(terms));
    if (path === '/report-card-templates/signature-options') return opts.signersFail ? json(500, { code: 'internal', detail: 'x' }) : json(200, { items: [...signers, { label: 'no code' }] });
    if ((method === 'POST' || method === 'PUT') && opts.writeFails) return json(opts.writeFails.status, opts.writeFails.body);
    if (path.endsWith('/copy')) return json(201, { ...tpl(), id: 'r2', ...body });
    if (method === 'POST' || method === 'PUT') return json(method === 'POST' ? 201 : 200, { ...tpl(), ...body });
    if (path === '/report-card-templates') return json(200, page(opts.rows ?? []));
    return json(404, {});
  }) as typeof fetch;
  const session = createWebSession(fetchFn);
  void session.restore();
  const view = render(
    <MemoryRouter>
      <AuthProvider session={session}>
        <AccessProvider>{ui}</AccessProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
  const writes = () => calls.filter((c) => (c.method === 'POST' || c.method === 'PUT') && !c.path.startsWith('/auth'));
  return { calls, view, writes };
}

const listPage = <ResourcePage descriptor={reportCardTemplatesDescriptor} />;

describe('report card editor helpers', () => {
  it('moves one item up or down and ignores a move past either end', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('keeps only well-formed signers and terms', () => {
    expect(readSigners({ items: [{ code: 'principal', label: 'Principal' }, { label: 'x' }, null] })).toEqual([{ code: 'principal', label: 'Principal' }]);
    expect(readSigners({})).toEqual([]);
    expect(readTerms([{ id: 't1', yearId: 'y1', yearName: '2026-27', title: 'Term 1' }, { id: 't2' }])).toEqual([{ id: 't1', yearId: 'y1', yearName: '2026-27', title: 'Term 1' }]);
  });
});

describe('report card templates', () => {
  it('lists class and terms, with All classes and Any term for empty ones', async () => {
    mount(listPage, ALL, { rows: [tpl(), tpl({ id: 'r2', code: 'ALL', title: 'Annual', classId: null, classCode: null, termIds: [], termCodes: [] })] });
    expect(await screen.findByText('Term 1 report card')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'VI' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'All classes' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Any term' })).toBeInTheDocument();
  });

  it('adds a template: class, terms of one year, signers in the chosen order', async () => {
    const user = userEvent.setup();
    const { writes } = mount(listPage, ALL, { rows: [tpl()] });
    await user.click(await screen.findByRole('button', { name: 'Add report card template' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^Code/), 'T2-7');
    await user.type(within(dialog).getByLabelText(/^Title/), 'Term 2 report card');
    const cls = within(dialog).getByLabelText(/^Class$/);
    await within(cls).findByRole('option', { name: 'Class 7' });
    expect(within(cls).getByRole('option', { name: 'All classes' })).toBeInTheDocument();
    await user.selectOptions(cls, 'c7');

    // ticking a term of 2026-27 disables the terms of other years; the value stays in date order
    await user.click(await within(dialog).findByLabelText('Term 2'));
    await user.click(within(dialog).getByLabelText('Term 1'));
    expect(within(dialog).getByLabelText('Term 2 (old)')).toBeDisabled();

    await user.click(await within(dialog).findByRole('button', { name: 'Add Principal' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add Class teacher' }));
    expect(within(dialog).queryByRole('button', { name: /no code/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Move Class teacher up' }));
    expect(screen.getByText('Class teacher moved to place 1.')).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText(/Print the grade legend/));
    await user.type(within(dialog).getByLabelText(/^Marks grid heading/), '  Scholastic areas ');

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: 'POST', path: '/report-card-templates' });
    expect(writes()[0].body).toEqual({
      code: 'T2-7', title: 'Term 2 report card', classId: 'c7', termIds: ['t1', 't2'], showAttendance: false, showGradeLegend: true, showStudentPhoto: false,
      showBoardLogo: false, signatures: ['class_teacher', 'principal'], classTeacherBlankLine: false, printDigitalSignatures: false, marksHeading: 'Scholastic areas',
      coScholasticHeading: null, nonScholasticHeading: null, footerNote: null, description: null, status: 'active',
    });
  });

  it('opens a saved template with its terms ticked and its signers in order, and saves it unchanged', async () => {
    const user = userEvent.setup();
    const { writes } = mount(listPage, ALL, { rows: [tpl()] });
    await user.click(await screen.findByRole('button', { name: 'Edit Term 1 report card' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByLabelText('Term 1')).toBeChecked();
    const order = await within(dialog).findByRole('list');
    expect(within(order).getAllByRole('listitem').map((li) => li.textContent?.replace(/^\d+\./, ''))).toEqual(['Principal', 'Class teacher']);
    await user.click(within(dialog).getByRole('button', { name: 'Remove Principal' }));
    expect(within(dialog).getByRole('button', { name: 'Add Principal' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: 'PUT', path: '/report-card-templates/r1', body: { classId: 'c6', termIds: ['t1'], signatures: ['class_teacher'], classTeacherBlankLine: true } });
  });

  it.each([
    ['classTeacherBlankLine', 'no_class_teacher', 'Add the class teacher to the signatures first, or turn this off.'],
    ['termIds', 'mixed_years', 'Choose terms of one academic year.'],
    ['signatures', 'invalid_choice', 'Unknown signer x. Choose from the list.'],
  ])('shows the server refusal on %s under that field and keeps the form open', async (field, code, message) => {
    const user = userEvent.setup();
    mount(listPage, ALL, { rows: [tpl()], writeFails: fieldError(code, field, message) });
    await user.click(await screen.findByRole('button', { name: 'Edit Term 1 report card' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByLabelText('Term 1');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('says when the signers cannot be loaded and loads them again on request', async () => {
    const user = userEvent.setup();
    const { calls } = mount(listPage, ALL, { rows: [], signersFail: true });
    await user.click(await screen.findByRole('button', { name: 'Add report card template' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText(/The signers could not be loaded/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(calls.filter((c) => c.path === '/report-card-templates/signature-options')).toHaveLength(2));
  });

  it('copies a template under a new code, and shows a code already in use under the code', async () => {
    const user = userEvent.setup();
    const { writes } = mount(listPage, ALL, { rows: [tpl()] });
    await user.click(await screen.findByRole('button', { name: 'Copy Term 1 report card' }));
    let dialog = screen.getByRole('alertdialog');
    await user.type(within(dialog).getByLabelText(/^New code/), 'T1-7');
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: 'POST', path: '/report-card-templates/r1/copy', body: { code: 'T1-7', title: null } });
    expect(await screen.findAllByText('Copied as T1-7.')).not.toHaveLength(0);

    const dup = mount(listPage, ALL, { rows: [tpl({ id: 'r3', title: 'Second' })], writeFails: fieldError('duplicate', 'code', 'Another report card template already uses this code.') });
    await user.click(await screen.findByRole('button', { name: 'Copy Second' }));
    dialog = screen.getByRole('alertdialog');
    const code = within(dialog).getByLabelText(/^New code/);
    await user.type(code, 'T1-6');
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }));
    expect(await within(dialog).findByText('Another report card template already uses this code.')).toBeInTheDocument();
    expect(code).toHaveAttribute('aria-invalid', 'true');
    expect(dup.writes()[0].body).toEqual({ code: 'T1-6', title: null });
  });

  it('a view-only role sees the list without add, edit, delete or copy', async () => {
    mount(listPage, ['crt.report_card_templates.view'], { rows: [tpl()] });
    expect(await screen.findByText('Term 1 report card')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add report card template' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Edit|Delete|Copy) / })).toBeNull();
  });

  it('sends the class and status filters to the list', async () => {
    const user = userEvent.setup();
    const { calls } = mount(listPage, ALL, { rows: [tpl()] });
    const cls = await screen.findByLabelText('Classes');
    await within(cls).findByRole('option', { name: 'Class 6' });
    await user.selectOptions(cls, 'c6');
    await user.selectOptions(screen.getByLabelText('Statuses'), 'inactive');
    await waitFor(() => expect(calls.some((c) => c.path === '/report-card-templates' && c.query.includes('classId=c6') && c.query.includes('status=inactive'))).toBe(true));
  });
});

describe('report card templates registration', () => {
  it('is not available without the crt module or without the view permission', async () => {
    mount(<RequirePermission path="/report-card-templates"><p>inside</p></RequirePermission>, ALL, { modules: ['stu'] });
    expect(await screen.findByText('Not available')).toBeInTheDocument();
    expect(screen.queryByText('inside')).toBeNull();
  });

  it('opens with the module and the view permission', async () => {
    mount(<RequirePermission path="/report-card-templates"><p>inside</p></RequirePermission>, ['crt.report_card_templates.view']);
    expect(await screen.findByText('inside')).toBeInTheDocument();
  });

  it('matches the server screen (id, permission, module) and has an icon', () => {
    expect(registry.report_card_templates).toMatchObject({ permission: 'crt.report_card_templates.view', module: 'crt', parity: 'Companion', web: { path: '/report-card-templates' } });
    expect(NAV_ICONS.report_card_templates).toBeDefined();
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    const d = reportCardTemplatesDescriptor;
    const keys = d.fields.map((f) => f.key).sort();
    expect(Object.keys(d.toInput(blankValues(d.fields))).sort()).toEqual(keys);
    expect(Object.keys(d.toForm(tpl())).sort()).toEqual(keys);
    expect(d.toInput(d.toForm(tpl()))).toMatchObject({ classId: 'c6', termIds: ['t1'], signatures: ['principal', 'class_teacher'], footerNote: null });
    expect(d.toInput(blankValues(d.fields))).toMatchObject({ classId: null, termIds: [], signatures: [] });
  });
});
