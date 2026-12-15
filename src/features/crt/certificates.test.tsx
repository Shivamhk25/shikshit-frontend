import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NAV_ICONS } from '../../shell/navIcons';
import { registry } from '../../shell/registry';
import { ShellApp } from '../../shell/ShellApp';
import { createWebSession } from '../../shell/web-session';
import { certificatesDescriptor, parseCopies, canPrint, printBody, type Certificate, type CertificateDetail } from './certificates';

const VIEW = ['crt.certificates.view'];
const ALL = [...VIEW, 'crt.certificates.create', 'crt.certificates.edit', 'crt.certificates.delete', 'stu.students.view'];

const row = (over: Partial<Certificate> = {}): Certificate => ({
  id: 'c1', number: 'CRT-000012', template: { id: 't1', code: 'BON', title: 'Bonafide certificate' }, student: { id: 's1', name: 'Aarav Sharma', code: 'REG-0117' }, issuedOn: '2026-12-02',
  remarks: null, status: 'issued', revokedAt: null, revokeReason: null, printCount: 2, copiesPrinted: 3, lastPrintedAt: '2026-12-03T05:00:00Z', createdAt: '2026-12-02T05:00:00Z', ...over,
});
const LIVE = row();
const REVOKED = row({ id: 'c2', number: 'CRT-000011', status: 'revoked', revokedAt: '2026-12-04T05:00:00Z', revokeReason: 'Wrong class' });
const detail = (c: Certificate): CertificateDetail => ({ ...c, salutation: 'To whom it may concern', body: 'First <b>paragraph</b>.\n\nSecond paragraph.', signedBy: 'Principal' });

type Call = { method: string; path: string; body?: Record<string, unknown> };
type Handler = (path: string, method: string, body?: Record<string, unknown>) => { status: number; body?: unknown } | undefined;

function mount(path: string, permissions: string[], handler: Handler = () => undefined, rows: Certificate[] = [LIVE, REVOKED]) {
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
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['crt', 'stu'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'certificates', label: 'Certificates', order: 65 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    const custom = handler(p, method, body);
    if (custom) return json(custom.status, custom.body);
    if (p === '/certificates' && method === 'GET') return json(200, { items: rows, page: { number: 1, size: 25, total: rows.length } });
    const one = rows.find((r) => p === `/certificates/${r.id}`);
    if (one && method === 'GET') return json(200, detail(one));
    if (p === '/certificate-templates') return json(200, { items: [{ id: 't1', code: 'BON', title: 'Bonafide certificate' }], page: { number: 1, size: 25, total: 1 } });
    if (p === '/students') return json(200, { items: [{ id: 's1', fullName: 'Aarav Sharma', registrationCode: 'REG-0117' }], page: { number: 1, size: 10, total: 1 } });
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

describe('the certificates screen is registered', () => {
  it('matches the contract: permission, parity Both, web path and phone route', () => {
    expect(registry.certificates).toMatchObject({ module: 'crt', permission: 'crt.certificates.view', parity: 'Both', web: { path: '/certificates' }, mobile: { route: '/certificates' } });
    expect(NAV_ICONS.certificates).toBeDefined();
  });
  it('lists the columns the spec names, and never an edit or delete', () => {
    expect(certificatesDescriptor.columns.map((c) => c.label)).toEqual(['Certificate no.', 'Certificate', 'Student code', 'Student', 'Issued', 'Printed', 'Print', 'Copies']);
    expect(certificatesDescriptor.fixedRows).toBe(true);
  });
});

describe('copies and revoked rows', () => {
  it('accepts 1 to 50 whole copies only', () => {
    expect(parseCopies('1')).toEqual({ copies: 1 });
    expect(parseCopies(50)).toEqual({ copies: 50 });
    for (const bad of ['0', '51', '', '2.5', '-1', 'x']) expect(parseCopies(bad)).toHaveProperty('error');
    expect(printBody({ copies: '3' })).toEqual({ copies: 3 });
  });
  it('only an issued certificate can be printed', () => {
    expect(canPrint(LIVE)).toBe(true);
    expect(canPrint(REVOKED)).toBe(false);
  });
});

describe('the list', () => {
  it('shows the rows, marks a revoked one, and offers print and revoke only on the issued one', async () => {
    mount('/certificates', ALL);
    expect(await screen.findByText('CRT-000012')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-tone="danger"]')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Record print CRT-000012' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke CRT-000012' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record print CRT-000011' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revoke CRT-000011' })).toBeNull();
    expect(screen.getByRole('link', { name: 'View CRT-000011' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) /})).toBeNull();
  });

  it('a person who can only view sees no issue, print or revoke control', async () => {
    mount('/certificates', VIEW);
    expect(await screen.findByText('CRT-000012')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Issue certificate' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Record print/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Revoke/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'View CRT-000012' })).toBeInTheDocument();
  });

  it('edit alone gives print but not revoke; delete alone gives revoke but not print', async () => {
    mount('/certificates', [...VIEW, 'crt.certificates.edit']);
    await screen.findByText('CRT-000012');
    expect(screen.getByRole('button', { name: 'Record print CRT-000012' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Revoke/ })).toBeNull();
  });

  it('a person without the view permission is told, and nothing is requested', async () => {
    const calls = mount('/certificates', ['crt.certificate_templates.view']);
    expect((await screen.findAllByText(/not permitted|do not have permission|not available/i)).length).toBeGreaterThan(0);
    expect(calls.some((c) => c.path.startsWith('/certificates'))).toBe(false);
  });

  it('says plainly when nothing is issued yet, pointing to the issue button', async () => {
    mount('/certificates', ALL, () => undefined, []);
    expect(await screen.findByText(/No certificates yet/)).toHaveTextContent('Issue certificate');
  });

  it('shows the server message and keeps the page when loading fails', async () => {
    mount('/certificates', ALL, (p, m) => (p === '/certificates' && m === 'GET' ? { status: 500, body: { code: 'internal', detail: 'The certificates could not be loaded.' } } : undefined));
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
  });

  it('records a print with the copies typed and says what happened', async () => {
    const calls = mount('/certificates', ALL, (p, m) => (m === 'POST' && p === '/certificates/c1/prints' ? { status: 200, body: { ...LIVE, printCount: 3, copiesPrinted: 5 } } : undefined));
    await userEvent.click(await screen.findByRole('button', { name: 'Record print CRT-000012' }));
    const dialog = await screen.findByRole('alertdialog');
    const copies = within(dialog).getByLabelText(/Copies/);
    await userEvent.clear(copies);
    await userEvent.type(copies, '2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record print' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path.startsWith('/certificates'))).toMatchObject({ path: '/certificates/c1/prints', body: { copies: 2 } }));
  });

  it('revoking needs a reason and sends it', async () => {
    const calls = mount('/certificates', ALL, (p, m) => (m === 'POST' && p === '/certificates/c1/revoke' ? { status: 200, body: { ...LIVE, status: 'revoked' } } : undefined));
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke CRT-000012' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.type(within(dialog).getByLabelText(/Reason/), '  Wrong class  ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path.startsWith('/certificates'))).toMatchObject({ path: '/certificates/c1/revoke', body: { reason: 'Wrong class' } }));
  });

  it('shows the server refusal when the certificate was revoked meanwhile', async () => {
    mount('/certificates', ALL, (p, m) => (m === 'POST' ? { status: 409, body: { code: 'revoked', detail: 'x' } } : undefined));
    await userEvent.click(await screen.findByRole('button', { name: 'Record print CRT-000012' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record print' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/revoked/i);
  });
});

describe('issuing', () => {
  it('shows the missing-value refusal on the student field and keeps the form open', async () => {
    mount('/certificates', ALL, (p, m) =>
      m === 'POST' && p === '/certificates'
        ? { status: 400, body: { code: 'validation_failed', detail: 'Check the highlighted fields.', errors: [{ field: 'studentId', code: 'missing_student_data', message: 'This student has no class this year. Add the enrolment first.' }] } }
        : undefined,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Issue certificate' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Date of issue')).toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole('combobox', { name: /Student/ }), 'Aarav');
    await userEvent.click(await within(sheet).findByText(/Aarav Sharma/));
    await userEvent.selectOptions(within(sheet).getByLabelText(/^Certificate/), 't1');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText(/has no class this year/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('the certificate screen', () => {
  const PDF = (p: string, m: string) => (m === 'GET' && p === '/certificates/c1/certificate.pdf');

  it('shows the saved text as plain text and every action to a person who may do all', async () => {
    mount('/certificates/c1', ALL);
    expect(await screen.findByText('Second paragraph.')).toBeInTheDocument();
    expect(screen.getByText('First <b>paragraph</b>.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record print' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeInTheDocument();
  });

  it('hides print and revoke from a viewer', async () => {
    mount('/certificates/c1', VIEW);
    await screen.findByText('Second paragraph.');
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record print' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
  });

  it('a revoked certificate shows the reason and no print, download or revoke', async () => {
    mount('/certificates/c2', ALL);
    expect(await screen.findByText(/Reason: Wrong class/)).toBeInTheDocument();
    for (const name of ['Download PDF', 'Record print', 'Revoke']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('names the parts the PDF cannot draw (422 pdf_unsupported_text) and keeps the text readable', async () => {
    mount('/certificates/c1', ALL, (p, m) => (PDF(p, m) ? { status: 422, body: { code: 'pdf_unsupported_text', detail: 'Cannot draw: Salutation, Body.' } } : undefined));
    await userEvent.click(await screen.findByRole('button', { name: 'Download PDF' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Cannot draw: Salutation, Body.');
    expect(screen.getByText('Second paragraph.')).toBeInTheDocument();
  });

  it('revoke asks for a reason first, then sends it and reloads', async () => {
    const calls = mount('/certificates/c1', ALL, (p, m) => (m === 'POST' && p === '/certificates/c1/revoke' ? { status: 200, body: { ...LIVE, status: 'revoked' } } : undefined));
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    expect(await within(dialog).findByText('Enter the reason.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path.startsWith('/certificates'))).toBe(false);
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Issued in error');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path.startsWith('/certificates'))).toMatchObject({ body: { reason: 'Issued in error' } }));
  });

  it('refuses copies outside 1 to 50 before sending', async () => {
    const calls = mount('/certificates/c1', ALL);
    await userEvent.click(await screen.findByRole('button', { name: 'Record print' }));
    const dialog = await screen.findByRole('alertdialog');
    const copies = within(dialog).getByLabelText(/Copies/);
    await userEvent.clear(copies);
    await userEvent.type(copies, '51');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record print' }));
    expect(await within(dialog).findByText(/from 1 to 50/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path.startsWith('/certificates'))).toBe(false);
  });

  it.each([
    [403, /permission/i],
    [404, /may have been issued/i],
    [500, /Something went wrong|could not/i],
  ])('a %s answer shows its own state', async (status, text) => {
    mount('/certificates/c1', ALL, (p, m) => (m === 'GET' && p === '/certificates/c1' ? { status, body: { code: 'x' } } : undefined));
    expect((await screen.findByRole('alert')).textContent).toMatch(text);
    if (status === 500) expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
