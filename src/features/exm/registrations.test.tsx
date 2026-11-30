import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { entranceRegistrationsDescriptor as d } from './registrations';
import { batchMessage, closedReason, refusals, refusedById } from './registerBatch';
import { TOO_LARGE, exportFileName, exportParams } from './candidatesCsv';

const perms = (actions: string[], extra: string[] = []) => [...actions.map((a) => `exm.entrance_exam_registrations.${a}`), ...extra];
const MANAGER = perms(['view', 'create', 'edit', 'delete']);
const page = (items: unknown[]) => ({ items, page: { number: 1, size: 25, total: items.length } });

const cand = (n: number, o: Record<string, unknown> = {}) => ({
  id: `c${n}`, entranceExamId: 'ee1', entranceExamCode: 'EEX-000001', entranceExamTitle: 'Class 6 admission test', examDate: '2027-02-14', rollNumber: n,
  studentRegistrationId: `r${n}`, applicationNumber: `REG-00004${n}`, applicantName: `Applicant ${n}`, classId: 'c6', className: 'Class 6', status: 'registered',
  withdrawnAt: null, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', ...o,
});
const candidates = [cand(1, { applicantName: 'Diya Singh' }), cand(2, { applicantName: 'Kabir Iyer', status: 'withdrawn', withdrawnAt: '2026-12-03T10:00:00Z' })];
const exams = [{ id: 'ee1', code: 'EEX-000001', yearId: 'y2', title: 'Class 6 admission test', examDate: '2027-02-14' }];
const applicants = [
  { id: 'r5', applicationNumber: 'REG-000045', fullName: 'Asha Rao', className: 'Class 6', status: 'submitted' },
  { id: 'r6', applicationNumber: 'REG-000046', fullName: 'Ravi Kumar', className: 'Class 6', status: 'accepted' },
  // Withdrawn from the exam (candidate c2) while the application stays open: may be registered again (A-35 c).
  { id: 'r2', applicationNumber: 'REG-000042', fullName: 'Kabir Iyer', className: 'Class 6', status: 'under_review' },
  // Closed applications: listed, never selectable (A-35 b).
  { id: 'r7', applicationNumber: 'REG-000047', fullName: 'Meera Das', className: 'Class 6', status: 'rejected' },
  { id: 'r8', applicationNumber: 'REG-000048', fullName: 'Tara Bose', className: 'Class 6', status: 'withdrawn' },
];

type Opts = { exportStatus?: number; exportHold?: Promise<void>; listStatus?: number; empty?: boolean; refuse?: { field: string; message: string }[]; batch?: { created: number; reRegistered: number; alreadyRegistered: number } };

/** A fake of the contract: session, /me/access with the given permissions, the candidates, exams and applicants. Records every call. */
function mount(permissions: string[], opts: Opts = {}) {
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
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#2F5BFF' }, modules: ['exm', 'adm'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'entrance_exam_registrations', label: 'Entrance exam registrations', order: 2 }] },
        mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      }, { 'X-Access-Version': '1' });
    }
    if (path === '/entrance-exam-registrations/export.csv') {
      if (opts.exportHold) await opts.exportHold;
      if (opts.exportStatus) return json(opts.exportStatus, { code: opts.exportStatus === 422 ? 'export_too_large' : 'bad_request', detail: 'More than 5000 rows.' });
      return new Response('Exam code,Roll\nEEX-000001,1\n', { status: 200, headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="entrance-exam-candidates-2026-12-05.csv"' } });
    }
    if (method === 'POST' && path.endsWith('/withdraw')) return json(200, { ...candidates[0], status: 'withdrawn', withdrawnAt: '2026-12-05T10:00:00Z' });
    if (method === 'POST' && path === '/entrance-exam-registrations') {
      if (opts.refuse) return json(400, { code: 'validation', errors: opts.refuse });
      return json(200, { items: [], ...(opts.batch ?? { created: 1, reRegistered: 0, alreadyRegistered: 0 }) });
    }
    if (path === '/entrance-exam-registrations') {
      if (opts.listStatus) return json(opts.listStatus, { code: 'forbidden', detail: 'You do not have access to this.' });
      return json(200, page(opts.empty ? [] : candidates));
    }
    if (path === '/entrance-exams') return json(200, page(exams));
    if (path === '/student-registrations') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      return json(200, page(applicants.filter((a) => !q || a.fullName.toLowerCase().includes(q))));
    }
    return json(200, page([]));
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/entrance-exam-registrations']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}
const exports = (calls: ReturnType<typeof mount>) => calls.filter((c) => c.path.startsWith('/entrance-exam-registrations/export.csv'));
const lists = (calls: ReturnType<typeof mount>) => calls.filter((c) => c.method === 'GET' && c.path.startsWith('/entrance-exam-registrations?'));

describe('entrance exam registrations', () => {
  it('a read-only user (Registrar) sees the candidates and a detail sheet, but no register, withdraw, edit or delete', async () => {
    const calls = mount(perms(['view']));
    expect(await screen.findByText('Diya Singh')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Kabir Iyer/ })).getByText('Withdrawn')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register applicants' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Withdraw|Edit|Delete)/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
    expect(lists(calls)[0]!.path).toContain('sort=entranceExamCode%2CrollNumber');

    await userEvent.click(screen.getByRole('button', { name: 'View REG-000042 · Kabir Iyer' }));
    const sheet = await screen.findByRole('dialog', { name: 'REG-000042 · Kabir Iyer' });
    expect(within(sheet).getByText('Class 6 admission test (EEX-000001)')).toBeInTheDocument();
    expect(within(sheet).getByText('14 Feb 2027')).toBeInTheDocument();
    expect(within(sheet).getByText('Withdrawn on')).toBeInTheDocument();
    expect(within(sheet).getByText('3 Dec 2026')).toBeInTheDocument();
  });

  it('is not available without the view permission, and the list is not fetched', async () => {
    const calls = mount(['exm.entrance_exams.view']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(lists(calls)).toHaveLength(0);
  });

  it('shows the server’s refusal (403, for example a class-section grant) with a retry', async () => {
    mount(perms(['view']), { listStatus: 403 });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You do not have access to this.');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says how to start when nobody is registered yet', async () => {
    mount(MANAGER, { empty: true });
    expect(await screen.findByText(/No candidates yet\. Use “Register applicants” to create the first one\./)).toBeInTheDocument();
  });

  it('sends the exam and status filters with the list request', async () => {
    const calls = mount(perms(['view']));
    await screen.findByText('Diya Singh');
    await userEvent.selectOptions(screen.getByLabelText('Entrance exam'), await screen.findByRole('option', { name: 'Class 6 admission test' }));
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'withdrawn');
    await waitFor(() => expect(lists(calls).some((c) => c.path.includes('entranceExamId=ee1') && c.path.includes('status=withdrawn'))).toBe(true));
  });

  it('a manager registers several applicants for one exam in one batch and hears what was added', async () => {
    const calls = mount(MANAGER, { batch: { created: 1, reRegistered: 0, alreadyRegistered: 1 } });
    await screen.findByText('Diya Singh');
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Register applicants' }));
    const sheet = await screen.findByRole('dialog', { name: 'Register applicants' });
    expect(within(sheet).getByLabelText('Find applicants')).toBeDisabled();
    await userEvent.selectOptions(within(sheet).getByLabelText('Entrance exam *'), await within(sheet).findByRole('option', { name: /Class 6 admission test \(EEX-000001\)/ }));
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: 'REG-000045 · Asha Rao · Class 6' }));
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'REG-000046 · Ravi Kumar · Class 6' }));
    expect(within(sheet).getByText('2 chosen')).toBeInTheDocument();
    // Only applicants of the exam's academic year are offered.
    expect(calls.some((c) => c.path.startsWith('/student-registrations?') && c.path.includes('yearId=y2'))).toBe(true);
    const before = lists(calls).length;
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register 2 applicants' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Register applicants' })).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'POST' && c.path === '/entrance-exam-registrations')?.body).toEqual({ entranceExamId: 'ee1', studentRegistrationIds: ['r5', 'r6'] });
    expect(screen.getByRole('status')).toHaveTextContent('1 applicant newly registered, 0 registered again with their roll number, 1 already registered.');
    await waitFor(() => expect(lists(calls).length).toBeGreaterThan(before));
  });

  it('names each refused applicant, registers nobody and keeps the sheet open', async () => {
    mount(MANAGER, { refuse: [{ field: 'studentRegistrationIds[1]', message: 'This applicant applied for a class the exam is not for.' }] });
    await userEvent.click(await screen.findByRole('button', { name: 'Register applicants' }));
    const sheet = await screen.findByRole('dialog', { name: 'Register applicants' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Entrance exam *'), await within(sheet).findByRole('option', { name: /EEX-000001/ }));
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: /Asha Rao/ }));
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Ravi Kumar/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register 2 applicants' }));
    const alert = await within(sheet).findByRole('alert');
    expect(alert).toHaveTextContent('Nobody was registered.');
    expect(alert).toHaveTextContent('REG-000046 · Ravi Kumar · Class 6: This applicant applied for a class the exam is not for.');
    expect(alert).not.toHaveTextContent('Asha Rao');
  });

  it('asks for an exam and an applicant before sending anything', async () => {
    const calls = mount(MANAGER);
    await userEvent.click(await screen.findByRole('button', { name: 'Register applicants' }));
    const sheet = await screen.findByRole('dialog', { name: 'Register applicants' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Choose an entrance exam.');
    await userEvent.selectOptions(within(sheet).getByLabelText('Entrance exam *'), await within(sheet).findByRole('option', { name: /EEX-000001/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Choose at least one applicant.');
    expect(calls.some((c) => c.method === 'POST' && c.path === '/entrance-exam-registrations')).toBe(false);
  });

  it('withdraws a registered candidate after a red confirm that says they can be registered again with the same roll; withdrawn rows offer no Withdraw', async () => {
    const calls = mount(MANAGER);
    await screen.findByText('Diya Singh');
    expect(screen.queryByRole('button', { name: 'Withdraw REG-000042 · Kabir Iyer' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw REG-000041 · Diya Singh' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Withdraw this candidate?' });
    expect(dialog).not.toHaveTextContent(/cannot be undone/i);
    expect(dialog).toHaveTextContent('They can be registered for this exam again later and will keep roll 1');
    const confirm = within(dialog).getByRole('button', { name: 'Withdraw' });
    expect(confirm.className).toContain('bg-danger');
    await userEvent.click(confirm);
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/entrance-exam-registrations/c1/withdraw')).toBe(true));
    expect(await screen.findByRole('status')).toHaveTextContent('Diya Singh was withdrawn.');
  });

  it('lists rejected and withdrawn applications as not selectable, with the reason, and never sends them', async () => {
    const calls = mount(MANAGER);
    await userEvent.click(await screen.findByRole('button', { name: 'Register applicants' }));
    const sheet = await screen.findByRole('dialog', { name: 'Register applicants' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Entrance exam *'), await within(sheet).findByRole('option', { name: /EEX-000001/ }));
    const rejected = await within(sheet).findByRole('checkbox', { name: 'REG-000047 · Meera Das · Class 6' });
    const withdrawn = within(sheet).getByRole('checkbox', { name: 'REG-000048 · Tara Bose · Class 6' });
    expect(rejected).toBeDisabled();
    expect(rejected).toHaveAccessibleDescription('Application rejected, cannot be registered');
    expect(withdrawn).toBeDisabled();
    expect(withdrawn).toHaveAccessibleDescription('Application withdrawn, cannot be registered');
    expect(within(sheet).getByRole('checkbox', { name: /Asha Rao/ })).toBeEnabled();
    await userEvent.click(rejected);
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Asha Rao/ }));
    expect(within(sheet).getByText('1 chosen')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/entrance-exam-registrations')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/entrance-exam-registrations')?.body).toEqual({ entranceExamId: 'ee1', studentRegistrationIds: ['r5'] });
  });

  it('shows a closed-application refusal against the right applicant when the server still sends one', async () => {
    mount(MANAGER, { refuse: [{ field: 'studentRegistrationIds[0]', message: 'This application was rejected and cannot be registered for an exam.' }] });
    await userEvent.click(await screen.findByRole('button', { name: 'Register applicants' }));
    const sheet = await screen.findByRole('dialog', { name: 'Register applicants' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Entrance exam *'), await within(sheet).findByRole('option', { name: /EEX-000001/ }));
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: /Ravi Kumar/ }));
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Asha Rao/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register 2 applicants' }));
    const alert = await within(sheet).findByRole('alert');
    expect(alert).toHaveTextContent('REG-000046 · Ravi Kumar · Class 6: This application was rejected and cannot be registered for an exam.');
    expect(alert).not.toHaveTextContent('Asha Rao');
    expect(within(sheet).getByRole('button', { name: 'Remove REG-000046 · Ravi Kumar · Class 6 (refused)' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Remove REG-000045 · Asha Rao · Class 6' })).toBeInTheDocument();
  });

  it('a candidate withdrawn from the exam can be chosen again, and the result counts new, registered again and already registered', async () => {
    const calls = mount(MANAGER, { batch: { created: 1, reRegistered: 1, alreadyRegistered: 2 } });
    await userEvent.click(await screen.findByRole('button', { name: 'Register applicants' }));
    const sheet = await screen.findByRole('dialog', { name: 'Register applicants' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Entrance exam *'), await within(sheet).findByRole('option', { name: /EEX-000001/ }));
    expect(within(sheet).getByText(/A withdrawn candidate chosen again keeps their roll number\./)).toBeInTheDocument();
    const kabir = await within(sheet).findByRole('checkbox', { name: 'REG-000042 · Kabir Iyer · Class 6' });
    expect(kabir).toBeEnabled();
    await userEvent.click(kabir);
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Asha Rao/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Register 2 applicants' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Register applicants' })).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'POST' && c.path === '/entrance-exam-registrations')?.body).toEqual({ entranceExamId: 'ee1', studentRegistrationIds: ['r2', 'r5'] });
    expect(screen.getByRole('status')).toHaveTextContent('1 applicant newly registered, 1 registered again with their roll number, 2 already registered.');
  });

  it('is permission-driven: any role holding the permissions (the default Teacher too, A-35 a) gets Register and Withdraw', async () => {
    mount(perms(['view', 'create', 'edit'], ['stu.students.view']));
    await screen.findByText('Diya Singh');
    expect(screen.getByRole('button', { name: 'Register applicants' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw REG-000041 · Diya Singh' })).toBeInTheDocument();
  });

  it('a user who may register but not withdraw sees no Withdraw button', async () => {
    mount(perms(['view', 'create']));
    await screen.findByText('Diya Singh');
    expect(screen.getByRole('button', { name: 'Register applicants' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Withdraw/ })).not.toBeInTheDocument();
  });
});

describe('entrance exam registrations: Export CSV (A-35 d)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stubUrls = () => {
    const create = vi.fn((_b: Blob) => 'blob:x');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    return { create, revoke };
  };

  it('a read-only user exports what the list shows: the exam, status, search and sort, through the session, and the object URL is revoked', async () => {
    const urls = stubUrls();
    let release = () => {};
    const calls = mount(perms(['view']), { exportHold: new Promise<void>((r) => (release = r)) });
    await screen.findByText('Diya Singh');
    await userEvent.selectOptions(screen.getByLabelText('Entrance exam'), await screen.findByRole('option', { name: 'Class 6 admission test' }));
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'withdrawn');
    await userEvent.type(screen.getByRole('searchbox'), 'Diya');
    await userEvent.click(screen.getByRole('button', { name: 'Applicant' }));
    await userEvent.click(screen.getByRole('button', { name: 'Applicant' }));
    await waitFor(() => expect(lists(calls).some((c) => c.path.includes('q=Diya') && c.path.includes('sort=-applicant'))).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
    expect(await screen.findByRole('button', { name: /Exporting/ })).toBeDisabled();
    release();
    await waitFor(() => expect(urls.revoke).toHaveBeenCalledWith('blob:x'));
    expect(exports(calls)).toHaveLength(1);
    const sent = new URL(exports(calls)[0].path, 'http://x').searchParams;
    expect(Object.fromEntries(sent)).toEqual({ entranceExamId: 'ee1', status: 'withdrawn', q: 'Diya', sort: '-applicant' });
    expect(urls.create.mock.calls[0][0]).toMatchObject({ type: 'text/csv', size: 28 });
    expect(screen.getByRole('button', { name: /Export CSV/ })).toBeEnabled();
  });

  it('says to narrow the list when there are more than 5000 candidates (422 export_too_large)', async () => {
    const urls = stubUrls();
    mount(MANAGER, { exportStatus: 422 });
    await screen.findByText('Diya Singh');
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
    expect(await screen.findByText(TOO_LARGE)).toBeInTheDocument();
    expect(TOO_LARGE).toBe('Too many candidates to export; choose an exam or status first');
    expect(urls.create).not.toHaveBeenCalled();
  });

  it('is not offered without the view permission (the route guard stops the screen)', async () => {
    const calls = mount(['exm.entrance_exams.view']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
    expect(screen.queryByRole('button', { name: /Export CSV/ })).not.toBeInTheDocument();
    expect(exports(calls)).toHaveLength(0);
  });

  it('maps only the export parameters, only when set; the default sort is always sent', () => {
    expect(exportParams({ sort: 'entranceExamCode,rollNumber', q: '', filters: {} }).toString()).toBe('sort=entranceExamCode%2CrollNumber');
    expect(Object.fromEntries(exportParams({ sort: 'status', q: 'REG-1', filters: { entranceExamId: 'ee2', status: '', other: 'x' } }))).toEqual({ entranceExamId: 'ee2', q: 'REG-1', sort: 'status' });
    expect(Object.fromEntries(exportParams({ sort: 'rollNumber', q: '', filters: { status: 'registered' } }))).toEqual({ status: 'registered', sort: 'rollNumber' });
  });

  it('names the file as the server says, or with the date when the header is missing', () => {
    expect(exportFileName('attachment; filename="entrance-exam-candidates-2026-12-05.csv"')).toBe('entrance-exam-candidates-2026-12-05.csv');
    expect(exportFileName(null, new Date('2026-12-06T08:00:00Z'))).toBe('entrance-exam-candidates-2026-12-06.csv');
  });
});

describe('entrance exam registrations helpers', () => {
  it('words the batch result with all three counts', () => {
    expect(batchMessage(3, 0, 0)).toBe('3 applicants newly registered, 0 registered again with their roll number, 0 already registered.');
    expect(batchMessage(1, 2, 4)).toBe('1 applicant newly registered, 2 registered again with their roll number, 4 already registered.');
    expect(batchMessage(0, 0, 1)).toBe('0 applicants newly registered, 0 registered again with their roll number, 1 already registered.');
  });

  it('closes only rejected and withdrawn applications', () => {
    expect(closedReason('rejected')).toBe('Application rejected');
    expect(closedReason('withdrawn')).toBe('Application withdrawn');
    for (const open of ['submitted', 'under_review', 'accepted', undefined, null]) expect(closedReason(open)).toBeUndefined();
  });

  it('puts names back on refusals by their place in the request, and keeps other messages as they are', () => {
    const chosen = [{ id: 'a', label: 'REG-1 · A' }, { id: 'b', label: 'REG-2 · B' }];
    expect(refusals({ 'studentRegistrationIds[1]': 'Withdrawn earlier.', entranceExamId: 'Not found.' }, chosen)).toEqual(['REG-2 · B: Withdrawn earlier.', 'Not found.']);
    expect(refusedById({ 'studentRegistrationIds[1]': 'Rejected.', 'studentRegistrationIds[9]': 'x', entranceExamId: 'Not found.' }, chosen)).toEqual({ b: 'Rejected.' });
  });

  it('describes a list that is never edited in place', () => {
    expect(d.fixedRows).toBe(true);
    expect(d.fields).toHaveLength(0);
    expect(d.columns.map((c) => c.label)).toEqual(['Exam code', 'Roll', 'REG code', 'Applicant', 'Class', 'Status']);
    expect(d.rowActions?.[0]?.endpoint(cand(1) as never)).toBe('/entrance-exam-registrations/c1/withdraw');
  });
});
