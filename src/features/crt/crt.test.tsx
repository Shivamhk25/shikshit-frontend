import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { blankValues } from '../../crud/descriptor';
import { insertPlaceholder, readPlaceholders } from '../../crud/placeholders';
import { ResourcePage } from '../aca/ResourcePage';
import { AccessProvider } from '../../shell/AccessProvider';
import { AuthProvider } from '../../shell/AuthProvider';
import { NAV_ICONS } from '../../shell/navIcons';
import { RequirePermission } from '../../shell/pages';
import { registry } from '../../shell/registry';
import { createWebSession } from '../../shell/web-session';
import { certificateTemplatesDescriptor, type CertificateTemplate } from './certificateTemplates';
import { printTemplatesDescriptor, type PrintTemplate } from './printTemplates';

const CERT_ALL = ['view', 'create', 'edit', 'delete'].map((a) => `crt.certificate_templates.${a}`);
const PRINT_ALL = ['view', 'create', 'edit', 'delete'].map((a) => `crt.print_templates.${a}`);

const cert = (over: Partial<CertificateTemplate> = {}): CertificateTemplate => ({
  id: 'ct1', code: 'BON', title: 'Bonafide certificate', signedBy: 'Principal', printQr: true, salutation: null, description: null,
  body: 'This is to certify that {{student.name}} studies here.', status: 'active', ...over,
});
const print = (over: Partial<PrintTemplate> = {}): PrintTemplate => ({
  id: 'pt1', code: 'RCPT', documentKind: 'fee_receipt', title: 'Fee receipt', note: null, noteOnlyWhenApplies: false, signedBy: 'Cashier', perPage: 2,
  footerNote: null, description: null, isDefault: true, printQr: false, status: 'active', ...over,
});
const ph = (name: string, label: string) => ({ name, label, example: 'x' });

type Fail = { status: number; body: unknown };
interface Opts { modules?: string[]; rows?: unknown[]; postFails?: Fail }

function mount(ui: React.ReactNode, permissions: string[], opts: Opts = {}) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
    calls.push({ method, path, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access') {
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: opts.modules ?? ['crt'] }, permissions,
        scopes: {}, fieldMasks: {}, workspace: { home: 'x', navigation: [] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    }
    if (path === '/certificate-templates/placeholders') return json(200, { items: [ph('student.name', "Student's full name"), ph('school.name', 'School name'), { label: 'no name' }] });
    if (path === '/print-templates/tokens/fee_receipt') return json(200, { documentKind: 'fee_receipt', items: [ph('receipt.number', 'Receipt number')] });
    if (path === '/print-templates/tokens/transfer_certificate') return json(200, { documentKind: 'transfer_certificate', items: [ph('transfer.reason', 'Reason for leaving')] });
    if (method === 'POST' && opts.postFails) return json(opts.postFails.status, opts.postFails.body);
    if (method === 'POST') return json(201, { ...(opts.rows?.[0] as object), id: 'new' });
    if (path === '/certificate-templates' || path === '/print-templates') return json(200, { items: opts.rows ?? [], page: { number: 1, size: 25, total: (opts.rows ?? []).length } });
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
  return { calls, view };
}

const certPage = <ResourcePage descriptor={certificateTemplatesDescriptor} />;
const printPage = <ResourcePage descriptor={printTemplatesDescriptor} />;
const fieldError = (code: string, field: string, message: string): Fail => ({ status: 400, body: { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field, code, message }] } });

describe('placeholder helpers', () => {
  it('inserts {{name}} at the caret, replaces a selection, and refuses to pass the length limit', () => {
    expect(insertPlaceholder('Dear ,', 5, 5, 'student.name')).toEqual({ text: 'Dear {{student.name}},', caret: 21 });
    expect(insertPlaceholder('Dear NAME,', 5, 9, 'student.name')).toEqual({ text: 'Dear {{student.name}},', caret: 21 });
    expect(insertPlaceholder('', 0, 0, 'year.name', 13)).toEqual({ text: '{{year.name}}', caret: 13 });
    expect(insertPlaceholder('a', 1, 1, 'year.name', 13)).toBeNull();
  });

  it('keeps only well-formed entries from the server list', () => {
    expect(readPlaceholders({ items: [ph('a.b', 'A'), { label: 'x' }, null, { name: '' }] })).toEqual([ph('a.b', 'A')]);
    expect(readPlaceholders({})).toEqual([]);
  });
});

describe('certificate templates', () => {
  it('lists the server placeholders under the text and inserts one where the cursor is', async () => {
    const user = userEvent.setup();
    const { calls } = mount(certPage, CERT_ALL, { rows: [cert()] });
    await user.click(await screen.findByRole('button', { name: 'Add certificate template' }));
    const dialog = screen.getByRole('dialog');
    const body = within(dialog).getByLabelText(/^Certificate text/);
    const list = await within(dialog).findByRole('list', { name: 'Placeholders for certificate text' });
    expect(calls.some((c) => c.path === '/certificate-templates/placeholders')).toBe(true);
    expect(within(list).getAllByRole('button')).toHaveLength(2); // the entry without a name is dropped

    fireEvent.change(body, { target: { value: 'Dear , welcome.' } });
    (body as HTMLTextAreaElement).setSelectionRange(5, 5);
    await user.click(within(list).getByRole('button', { name: /Student's full name/ }));
    expect(body).toHaveValue('Dear {{student.name}}, welcome.');
    expect(document.activeElement).toBe(body);
    expect((body as HTMLTextAreaElement).selectionStart).toBe(21);
    expect(screen.getByText('Inserted {{student.name}}.')).toBeInTheDocument();
  });

  it('opens the salutation list on request, and sends the text exactly as written', async () => {
    const user = userEvent.setup();
    const { calls } = mount(certPage, CERT_ALL, { rows: [cert()] });
    await user.click(await screen.findByRole('button', { name: 'Add certificate template' }));
    const dialog = screen.getByRole('dialog');
    const toggle = within(dialog).getByRole('button', { name: 'Placeholders for salutation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    const list = await within(dialog).findByRole('list', { name: 'Placeholders for salutation' });
    await user.click(within(list).getByRole('button', { name: /School name/ }));
    expect(within(dialog).getByLabelText(/^Salutation/)).toHaveValue('{{school.name}}');

    await user.type(within(dialog).getByLabelText(/^Code/), 'STD');
    await user.type(within(dialog).getByLabelText(/^Title/), 'Study certificate');
    fireEvent.change(within(dialog).getByLabelText(/^Certificate text/), { target: { value: 'Line one.\n\n{{student.name}} studies here.' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'))?.body).toMatchObject({ code: 'STD', salutation: '{{school.name}}', body: 'Line one.\n\n{{student.name}} studies here.', printQr: false, status: 'active' }));
  });

  it.each([
    ['unknown_placeholder', 'Unknown placeholder: {{student.nme}}. Choose one from the list.'],
    ['markup_not_allowed', 'Use plain text: HTML tags are not allowed. A blank line starts a new paragraph.'],
  ])('shows the server refusal %s on the text field', async (code, message) => {
    const user = userEvent.setup();
    mount(certPage, CERT_ALL, { rows: [cert()], postFails: fieldError(code, 'body', message) });
    await user.click(await screen.findByRole('button', { name: 'Add certificate template' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^Code/), 'STD');
    await user.type(within(dialog).getByLabelText(/^Title/), 'Study');
    const body = within(dialog).getByLabelText(/^Certificate text/);
    fireEvent.change(body, { target: { value: 'x' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const shown = await within(dialog).findByText(message);
    expect(body).toHaveAttribute('aria-invalid', 'true');
    expect(body.getAttribute('aria-describedby')).toBe(shown.id);
    expect(screen.getByRole('dialog')).toBeInTheDocument(); // the form stays open to be fixed
  });

  it('never renders template text as markup', async () => {
    const user = userEvent.setup();
    const evil = '<img src=x onerror="window.__pwned=1"><b>bold</b>';
    const { view } = mount(certPage, CERT_ALL, { rows: [cert({ title: '<b>Bold title</b>', description: evil, body: evil })] });
    expect(await screen.findByText('<b>Bold title</b>')).toBeInTheDocument();
    expect(screen.getByText(evil)).toBeInTheDocument();
    expect(view.container.querySelector('img, b')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Edit <b>Bold title</b>' }));
    expect(within(screen.getByRole('dialog')).getByLabelText(/^Certificate text/)).toHaveValue(evil);
    expect(document.querySelector('img, b')).toBeNull();
  });

  it('has no code path that renders HTML from a string', () => {
    const dirs = [join(__dirname), join(__dirname, '../../crud')];
    for (const dir of dirs)
      for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n) && !n.includes('.test.')))
        expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML/);
  });

  it('a view-only role sees the list without add, edit or delete', async () => {
    mount(certPage, ['crt.certificate_templates.view'], { rows: [cert()] });
    expect(await screen.findByText('Bonafide certificate')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add certificate template' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Delete / })).toBeNull();
  });
});

describe('print templates', () => {
  it('shows the tokens of the chosen document, and follows a change of document', async () => {
    const user = userEvent.setup();
    const { calls } = mount(printPage, PRINT_ALL, { rows: [print()] });
    await user.click(await screen.findByRole('button', { name: 'Add print template' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Choose the document first; each one has its own tokens.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/print-templates/tokens'))).toBe(false);

    await user.selectOptions(within(dialog).getByLabelText(/^Document/), 'fee_receipt');
    const list = await within(dialog).findByRole('list', { name: 'Placeholders for note (small print)' });
    await user.click(within(list).getByRole('button', { name: /Receipt number/ }));
    expect(within(dialog).getByLabelText(/^Note \(small print\)/)).toHaveValue('{{receipt.number}}');

    await user.selectOptions(within(dialog).getByLabelText(/^Document/), 'transfer_certificate');
    expect(await within(dialog).findByRole('button', { name: /Reason for leaving/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Receipt number/ })).toBeNull();
    expect(calls.filter((c) => c.path.startsWith('/print-templates/tokens')).map((c) => c.path)).toEqual(['/print-templates/tokens/fee_receipt', '/print-templates/tokens/transfer_certificate']);
  });

  it('shows another_default on the default tick box', async () => {
    const user = userEvent.setup();
    const message = 'Another template is already the default for this document. Unset it first.';
    const { calls } = mount(printPage, PRINT_ALL, { rows: [print()], postFails: fieldError('another_default', 'isDefault', message) });
    await user.click(await screen.findByRole('button', { name: 'Add print template' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^Code/), 'RCPT2');
    await user.selectOptions(within(dialog).getByLabelText(/^Document/), 'fee_receipt');
    await user.type(within(dialog).getByLabelText(/^Title/), 'Two copies');
    const box = within(dialog).getByLabelText(/Use this template by default/);
    await user.click(box);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const shown = await within(dialog).findByText(message);
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box.getAttribute('aria-describedby')).toBe(shown.id);
    expect(calls.find((c) => c.method === 'POST' && !c.path.startsWith('/auth'))?.body).toMatchObject({ documentKind: 'fee_receipt', isDefault: true, perPage: 1, note: null });
  });

  it('a view-only role sees the list without add or edit', async () => {
    mount(printPage, ['crt.print_templates.view'], { rows: [print()] });
    expect(await screen.findByText('Fee receipt')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add print template' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
  });
});

describe('crt module gating and registration', () => {
  it.each([
    ['/certificate-templates', CERT_ALL],
    ['/print-templates', PRINT_ALL],
  ])('%s is not available when the school does not have the crt module', async (path, perms) => {
    mount(<RequirePermission path={path}><p>inside</p></RequirePermission>, perms, { modules: ['stu'] });
    expect(await screen.findByText('Not available')).toBeInTheDocument();
    expect(screen.queryByText('inside')).toBeNull();
  });

  it('opens with the module and the view permission', async () => {
    mount(<RequirePermission path="/certificate-templates"><p>inside</p></RequirePermission>, CERT_ALL);
    expect(await screen.findByText('inside')).toBeInTheDocument();
  });

  it('refuses a role without the view permission even with the module', async () => {
    mount(<RequirePermission path="/print-templates"><p>inside</p></RequirePermission>, CERT_ALL);
    expect(await screen.findByText('Not available')).toBeInTheDocument();
  });

  it('matches the server screen list (ids, permissions, module) and has icons', () => {
    expect(registry.certificate_templates).toMatchObject({ permission: 'crt.certificate_templates.view', module: 'crt', parity: 'Companion', web: { path: '/certificate-templates' } });
    expect(registry.print_templates).toMatchObject({ permission: 'crt.print_templates.view', module: 'crt', parity: 'Companion', web: { path: '/print-templates' } });
    expect(NAV_ICONS.certificate_templates).toBeDefined();
    expect(NAV_ICONS.print_templates).toBeDefined();
  });

  it('sends exactly the form fields, and a row round-trips through the form', () => {
    for (const [d, row] of [[certificateTemplatesDescriptor, cert()], [printTemplatesDescriptor, print()]] as const) {
      const keys = d.fields.map((f) => f.key).sort();
      expect(Object.keys(d.toInput(blankValues(d.fields))).sort()).toEqual(keys);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect(Object.keys((d.toForm as (r: any) => object)(row)).sort()).toEqual(keys);
      expect(Object.values(d.permissions).every((p) => p.startsWith('crt.'))).toBe(true);
    }
  });
});
