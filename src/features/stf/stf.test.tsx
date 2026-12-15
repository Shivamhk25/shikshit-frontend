import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import type { MyWorkspace, StaffProfile } from './api';
import { profilePatch, profileToForm, SELF_EDIT_FIELDS, STAFF_DOCUMENT_MAX_BYTES, staffDocumentProblem } from './profile';

const STAFF = ['stf.my_workspace.view', 'stf.my_profile.view', 'stf.my_profile.edit', 'stf.my_profile.create', 'stf.my_profile.delete', 'att.capture_attendance.view', 'att.student_absences.view'];

const workspace: MyWorkspace = {
  date: '2026-11-25',
  sections: [
    { classSectionId: 'cs1', name: 'Class 5 A', students: 32, attendanceMarked: true },
    { classSectionId: 'cs2', name: 'Class 6 B', students: 1, attendanceMarked: false },
  ],
  approvalsWaiting: 3,
  absenceReports: { thisWeek: 2 },
  notices: { unread: 1, latest: [{ id: 'n1', title: 'Staff meeting on Friday', createdAt: '2026-11-24T04:00:00Z' }] },
};

const profile: StaffProfile = {
  userId: 'u1', legalName: 'Asha Verma', loginEmail: 'asha@school.in', roles: ['Teacher'], staffType: null, employeeCode: null, joinedOn: null,
  preferredName: 'Asha', personalPhone: null, personalEmail: null, address: null, emergencyContacts: [{ name: 'Ravi Verma', relation: 'Spouse', phone: '9810012345' }],
};

type Opts = { permissions?: string[]; workspace?: MyWorkspace | number; profile?: number; patch?: { status: number; body?: unknown }; docs?: unknown[]; canApprove?: string[] };
type Call = { method: string; path: string; body?: unknown };

function mount(path: string, o: Opts = {}) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: p, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha Verma', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['stf', 'att', 'wfl'] }, permissions: o.permissions ?? STAFF, scopes: {}, fieldMasks: {},
        workspace: { home: 'home', navigation: [{ screenId: 'home', label: 'Home', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: o.canApprove ?? [] }, version: 1,
      });
    if (p === '/me/children') return json(200, { items: [] });
    if (p === '/me/workspace') return typeof o.workspace === 'number' ? json(o.workspace) : json(200, o.workspace ?? workspace);
    if (p === '/me/profile' && method === 'GET') return o.profile ? json(o.profile) : json(200, profile);
    if (p === '/me/profile' && method === 'PATCH') return o.patch ? json(o.patch.status, o.patch.body) : json(200, { ...profile, ...(calls.at(-1)?.body as object) });
    if (p === '/me/documents' && method === 'GET') return json(200, { items: o.docs ?? [] });
    if (p === '/me/documents/upload') return json(201, { fileId: 'f1', uploadUrl: 'https://store.example/put?sig=1', headers: { 'Content-Type': 'application/pdf' }, expiresAt: new Date(Date.now() + 6e5).toISOString() });
    if (p === '/me/documents' && method === 'POST') return json(201, { id: 'd9', userId: 'u1', title: 'B.Ed.', contentType: 'application/pdf', sizeBytes: 10, uploadedAt: '2026-11-25T04:00:00Z', uploadedBy: 'Asha Verma' });
    if (/^\/me\/documents\/[^/]+$/.test(p) && method === 'DELETE') return json(204);
    if (/^\/me\/documents\/[^/]+\/download$/.test(p)) return json(200, { url: 'https://store.example/get?sig=2', contentType: 'application/pdf', disposition: 'attachment', expiresAt: new Date(Date.now() + 3e5).toISOString() });
    return json(200, { items: [], page: { number: 1, size: 25, total: 0 } });
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('STF-01 staff workspace on the home page', () => {
  it('shows my sections with their attendance state, approvals waiting, absence reports and notices', async () => {
    mount('/');
    const day = await screen.findByRole('region', { name: 'Your day' });
    expect(within(day).getByText('Class 5 A')).toBeInTheDocument();
    expect(within(day).getByText('Attendance marked')).toBeInTheDocument();
    expect(within(day).getByText('Not yet')).toBeInTheDocument();
    expect(within(day).getByText('1 student')).toBeInTheDocument();
    expect(within(day).getByRole('link', { name: 'Capture attendance (1 to do)' })).toHaveAttribute('href', '/capture-attendance');
    expect(within(day).getByRole('heading', { name: 'My approvals' })).toBeInTheDocument();
    expect(within(day).getByRole('link', { name: 'Open approvals' })).toHaveAttribute('href', '/approvals');
    expect(within(day).getByRole('link', { name: 'See absence reports' })).toHaveAttribute('href', '/student-absences');
    expect(within(day).getByText('Staff meeting on Friday')).toBeInTheDocument();
  });

  it('hides each card the server answers with null', async () => {
    mount('/', { workspace: { ...workspace, sections: null, absenceReports: null } });
    const day = await screen.findByRole('region', { name: 'Your day' });
    expect(within(day).queryByText("Today's attendance")).not.toBeInTheDocument();
    expect(within(day).queryByText('Absence reports this week')).not.toBeInTheDocument();
    expect(within(day).getByText('My approvals')).toBeInTheDocument();
  });

  it('STF-06: shows My approvals for an approver even with nothing waiting, and still opens the inbox', async () => {
    mount('/', { canApprove: ['exam.marks'], workspace: { ...workspace, approvalsWaiting: 0 } });
    const day = await screen.findByRole('region', { name: 'Your day' });
    expect(within(day).getByRole('heading', { name: 'My approvals' })).toBeInTheDocument();
    expect(within(day).getByText('Nothing is waiting for your decision.')).toBeInTheDocument();
    expect(within(day).getByRole('link', { name: 'Open approvals' })).toHaveAttribute('href', '/approvals');
  });

  it('STF-06: hides My approvals from someone who cannot approve anything and has nothing waiting', async () => {
    mount('/', { canApprove: [], workspace: { ...workspace, approvalsWaiting: 0 } });
    const day = await screen.findByRole('region', { name: 'Your day' });
    expect(within(day).queryByText('My approvals')).not.toBeInTheDocument();
    expect(within(day).queryByRole('link', { name: 'Open approvals' })).not.toBeInTheDocument();
  });

  it('STF-06: shows the count to someone covering a colleague (requests waiting, no own approval rights)', async () => {
    mount('/', { canApprove: [], workspace: { ...workspace, approvalsWaiting: 7 } });
    const day = await screen.findByRole('region', { name: 'Your day' });
    expect(within(day).getByText('7')).toBeInTheDocument();
    expect(within(day).getByRole('link', { name: 'Open approvals' })).toHaveAttribute('href', '/approvals');
  });

  it('leaves the home page of an account without the workspace permission unchanged', async () => {
    const calls = mount('/', { permissions: [] });
    expect(await screen.findByText(/Welcome, Asha Verma/)).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/workspace')).toBe(false);
    expect(screen.queryByRole('region', { name: 'Your day' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /My profile/ })).not.toBeInTheDocument();
  });

  it('offers Try again when the workspace fails', async () => {
    mount('/', { workspace: 500 });
    expect(await screen.findByText(/Your day could not be loaded/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('STF-02 profile rules', () => {
  it('sends only the self-edit fields, whatever else the form holds', () => {
    const form = { ...profileToForm(profile), legalName: 'Someone else', roles: ['Admin'], employeeCode: 'E1' } as ReturnType<typeof profileToForm>;
    expect(Object.keys(profilePatch(form)).sort()).toEqual([...SELF_EDIT_FIELDS].sort());
  });

  it('drops blank contacts and keeps at most three', () => {
    const blank = { name: '', relation: '', phone: '' };
    const c = { name: 'A', relation: 'B', phone: '9810012345' };
    expect(profilePatch({ ...profileToForm(profile), contacts: [c, blank, c, c, c] }).emergencyContacts).toHaveLength(3);
  });

  it('refuses a file over 5 MB and anything but PDF, JPEG or PNG', () => {
    expect(staffDocumentProblem({ type: 'application/pdf', size: STAFF_DOCUMENT_MAX_BYTES })).toBeNull();
    expect(staffDocumentProblem({ type: 'application/pdf', size: STAFF_DOCUMENT_MAX_BYTES + 1 })).toBe('The file is larger than 5 MB.');
    expect(staffDocumentProblem({ type: 'image/webp', size: 10 })).toBe('Choose a PDF, JPEG or PNG file.');
  });
});

describe('STF-02 My profile page', () => {
  it('is reachable from my name and shows the read-only facts, with "Not recorded" for the unknown ones', async () => {
    mount('/');
    const link = (await screen.findAllByRole('link', { name: /My profile/ }))[0];
    await userEvent.click(link);
    expect(await screen.findByText('Kept by the school')).toBeInTheDocument();
    expect(screen.getByText('asha@school.in')).toBeInTheDocument();
    expect(screen.getAllByText('Not recorded')).toHaveLength(3);
    expect(screen.getByLabelText('Preferred name')).toHaveValue('Asha');
    expect(screen.getByLabelText('Contact 1 name')).toHaveValue('Ravi Verma');
  });

  it('saves only the self-edit fields', async () => {
    const calls = mount('/my-profile');
    await userEvent.type(await screen.findByLabelText('Personal phone'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    const body = calls.find((c) => c.method === 'PATCH')?.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([...SELF_EDIT_FIELDS].sort());
    expect(body.personalPhone).toBe('9876543210');
    expect(await screen.findByText('Profile saved.', { selector: '[role=status]' })).toBeInTheDocument();
  });

  it('stops a half-filled emergency contact before saving', async () => {
    const calls = mount('/my-profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Add a contact' }));
    await userEvent.type(screen.getByLabelText('Contact 2 name'), 'Meera');
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText(/Fill in the name, relation and phone/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('explains a read_only_field refusal', async () => {
    mount('/my-profile', { patch: { status: 400, body: { code: 'read_only_field', detail: 'legalName is read-only' } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('Some of these details can only be changed by the school office.')).toBeInTheDocument();
  });

  it('shows Not available without the profile permission', async () => {
    mount('/my-profile', { permissions: ['stf.my_workspace.view'] });
    expect(await screen.findByText('Not available')).toBeInTheDocument();
  });

  it('offers Try again when the profile fails', async () => {
    mount('/my-profile', { profile: 500 });
    expect(await screen.findByText(/Your profile could not be loaded/)).toBeInTheDocument();
  });
});

describe('STF-02 my documents', () => {
  const doc = { id: 'd1', userId: 'u1', title: 'Aadhaar card', contentType: 'image/png', sizeBytes: 204800, uploadedAt: '2026-11-20T04:00:00Z', uploadedBy: 'Asha Verma' };

  it('refuses a file over 5 MB before asking the server for an upload link', async () => {
    const calls = mount('/my-profile');
    await userEvent.type(await screen.findByLabelText('Title'), 'Degree');
    await userEvent.upload(screen.getByLabelText('File'), new File([new Uint8Array(STAFF_DOCUMENT_MAX_BYTES + 1)], 'big.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upload document' }));
    expect(await screen.findByText('The file is larger than 5 MB.')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/documents/upload')).toBe(false);
  });

  it('uploads with the signed link, then confirms', async () => {
    const put = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', put);
    const calls = mount('/my-profile');
    await userEvent.type(await screen.findByLabelText('Title'), 'B.Ed.');
    await userEvent.upload(screen.getByLabelText('File'), new File(['%PDF-1.4'], 'bed.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upload document' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/me/documents')).toBe(true));
    expect(calls.find((c) => c.path === '/me/documents/upload')?.body).toEqual({ contentType: 'application/pdf', sizeBytes: 8 });
    expect(put).toHaveBeenCalledWith('https://store.example/put?sig=1', expect.objectContaining({ method: 'PUT', headers: { 'Content-Type': 'application/pdf' } }));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/me/documents')?.body).toEqual({ fileId: 'f1', title: 'B.Ed.' });
  });

  it('lists documents and deletes one after asking', async () => {
    const calls = mount('/my-profile', { docs: [doc] });
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Aadhaar card' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete document' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/me/documents/d1')).toBe(true));
  });

  it('opens a document through a short link', async () => {
    const calls = mount('/my-profile', { docs: [doc] });
    await userEvent.click(await screen.findByRole('button', { name: 'Open Aadhaar card' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/me/documents/d1/download')).toBe(true));
  });
});
