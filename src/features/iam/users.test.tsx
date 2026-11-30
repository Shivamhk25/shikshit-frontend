import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import { AcceptInvitePage } from '../../shell/AcceptInvitePage';
import type { User } from './usersApi';

const ALL = ['iam.users.view', 'iam.users.create', 'iam.users.edit'];

function user(id: string, over: Partial<User> = {}): User {
  return { id, username: id, displayName: `Person ${id}`, email: null, phone: null, status: 'active', personType: null, personId: null, staffType: null, mustChangePassword: false, mfaEnabled: false, failedLoginCount: 0, lockedUntil: null, lastLoginAt: null, createdAt: '2026-11-01T00:00:00Z', ...over };
}

/** A fake of the contract: cookie session, /me/access as user "me", and the users endpoints. */
function fakeServer(permissions: string[], initial: User[]) {
  const users = [...initial];
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method, path: path + url.search, body });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access') {
      return json(200, {
        user: { id: 'me', name: 'Asha', tier: 'tenant' },
        tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['iam'] },
        permissions,
        scopes: {},
        fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'home', label: 'Home', order: 1 }, { screenId: 'users', label: 'Users', order: 2 }] },
        mobile: { tabs: [], features: [] },
        approvals: { canApprove: [] },
        version: 1,
      });
    }
    if (path === '/users' && method === 'GET') {
      const status = url.searchParams.get('status');
      const items = users.filter((u) => !status || u.status === status);
      return json(200, { items, page: { number: 1, size: 25, total: items.length } });
    }
    if (path === '/users' && method === 'POST') {
      if (body?.staffType === 'not_set') return json(400, { code: 'validation_failed', errors: [{ field: 'staffType', message: 'not_set is only for updates.' }] });
      const u = user('new1', { username: String(body?.username), displayName: String(body?.displayName), email: (body?.email as string | null) ?? null, staffType: (body?.staffType as User['staffType']) ?? null, status: 'invited' });
      users.push(u);
      return json(201, { ...u, inviteLink: '/accept-invite?token=abc123', emailQueued: Boolean(body?.email) });
    }
    if (/^\/users\/[^/]+$/.test(path) && method === 'PATCH') {
      const u = users.find((x) => path.endsWith(`/${x.id}`))!;
      if (body?.staffType && (u.id === 'refused' || (u.personType && u.personType !== 'staff'))) return json(400, { code: 'validation_failed', errors: [{ field: 'staffType', message: 'Only a staff account has a staff type; this account is linked to a student or guardian.' }] });
      if (body?.staffType === 'not_set') {
        Object.assign(u, body, { staffType: null });
        return json(200, u);
      }
      Object.assign(u, body);
      return json(200, u);
    }
    if (path === '/roles') return json(200, { items: [{ id: 'r-adm', code: 'admin', name: 'Admin', description: null, isSystem: true, holderCount: 1, permissionCount: 9, updatedAt: '' }, { id: 'r-clerk', code: 'clerk', name: 'Clerk', description: 'Front office', isSystem: false, holderCount: 0, permissionCount: 2, updatedAt: '' }] });
    if (/^\/users\/[^/]+\/roles$/.test(path) && method === 'GET') return json(200, { items: [] });
    if (/^\/users\/[^/]+\/roles$/.test(path) && method === 'PUT') return json(200, { items: [] });
    const m = /^\/users\/([^/]+)\/(.+)$/.exec(path);
    if (m && method === 'POST') {
      const u = users.find((x) => x.id === m[1])!;
      if (m[2] === 'deactivate') u.status = 'disabled';
      if (m[2] === 'reset-password') return json(200, { ...u, resetLink: '/accept-invite?token=reset9' });
      return json(200, u);
    }
    return json(404, {});
  }) as typeof fetch;
  return { fetchFn, calls };
}

function mount(permissions: string[], initial: User[]) {
  const server = fakeServer(permissions, initial);
  render(
    <MemoryRouter initialEntries={['/users']}>
      <ShellApp session={createWebSession(server.fetchFn)} />
    </MemoryRouter>,
  );
  return server;
}

const row = async (name: string) => (await screen.findByText(name)).closest('tr')!;

describe('users page', () => {
  it('shows users read-only without the edit and create permissions', async () => {
    mount(['iam.users.view'], [user('u1')]);
    expect(await screen.findByText('Person u1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add user/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Roles of/ })).not.toBeInTheDocument();
  });

  it('offers only the actions the server accepts for each status, and never disabling yourself', async () => {
    mount(ALL, [user('me', { displayName: 'Myself' }), user('inv', { status: 'invited' }), user('off', { status: 'disabled' }), user('lck', { status: 'locked' })]);
    const mine = within(await row('Myself'));
    expect(mine.queryByRole('button', { name: /^Disable/ })).not.toBeInTheDocument();
    expect(mine.queryByRole('button', { name: /^Lock/ })).not.toBeInTheDocument();
    expect(mine.getByRole('button', { name: /^Reset password/ })).toBeInTheDocument();
    const invited = within(await row('Person inv'));
    expect(invited.queryByRole('button', { name: /^Lock/ })).not.toBeInTheDocument();
    expect(invited.getByRole('button', { name: /^Disable/ })).toBeInTheDocument();
    const off = within(await row('Person off'));
    expect(off.getAllByRole('button').map((b) => b.textContent)).toEqual(['', 'Reactivate']);
    expect(within(await row('Person lck')).getByRole('button', { name: /^Unlock/ })).toBeInTheDocument();
  });

  it('adds a user and shows the one-time invite link as a full address', async () => {
    const server = mount(ALL, []);
    await userEvent.click(await screen.findByRole('button', { name: /Add user/ }));
    await userEvent.type(screen.getByLabelText(/Username/), 'teacher1');
    await userEvent.type(screen.getByLabelText(/Display name/), 'Asha Rao');
    await userEvent.click(screen.getByRole('button', { name: /Add and get invite link/ }));
    expect(await screen.findByTestId('one-time-link')).toHaveTextContent(`${window.location.origin}/accept-invite?token=abc123`);
    expect(server.calls.find((c) => c.method === 'POST' && c.path === '/users')?.body).toEqual({ username: 'teacher1', displayName: 'Asha Rao', email: null, phone: null });
    expect(screen.getByText(/Send this link to/)).toBeInTheDocument();
  });

  it('says where the invite was emailed when the server queued it', async () => {
    mount(ALL, []);
    await userEvent.click(await screen.findByRole('button', { name: /Add user/ }));
    await userEvent.type(screen.getByLabelText(/Username/), 'teacher2');
    await userEvent.type(screen.getByLabelText(/Display name/), 'Ravi Kumar');
    await userEvent.type(screen.getByLabelText(/^Email/), 'ravi@school.test');
    await userEvent.click(screen.getByRole('button', { name: /Add and get invite link/ }));
    expect(await screen.findByTestId('one-time-link')).toBeInTheDocument();
    expect(screen.getByText(/We emailed this link to/)).toHaveTextContent('ravi@school.test');
    expect(screen.queryByText(/Send this link to/)).not.toBeInTheDocument();
  });

  it('asks before disabling, then disables', async () => {
    const server = mount(ALL, [user('u1')]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Disable/ }));
    expect(server.calls.some((c) => c.path.endsWith('/deactivate'))).toBe(false);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Disable' }));
    expect(await screen.findByText('Disabled', { selector: 'span' })).toBeInTheDocument();
    expect(server.calls.some((c) => c.method === 'POST' && c.path === '/users/u1/deactivate')).toBe(true);
  });

  it('gives a user roles from the shield button, only for those who may see roles', async () => {
    const server = mount([...ALL, 'iam.roles.view'], [user('u1')]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: 'Roles of Person u1' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: /Clerk/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save roles' }));
    expect(server.calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', path: '/users/u1/roles', body: { roleIds: ['r-clerk'] } });
  });

  it('offers to reset two-step sign-in only for others who have it on', async () => {
    const server = mount(ALL, [user('me', { displayName: 'Myself', mfaEnabled: true }), user('u1', { mfaEnabled: true }), user('u2')]);
    expect(within(await row('Myself')).queryByRole('button', { name: /^Reset two-step/ })).not.toBeInTheDocument();
    expect(within(await row('Person u2')).queryByRole('button', { name: /^Reset two-step/ })).not.toBeInTheDocument();
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Reset two-step/ }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reset two-step' }));
    expect(await screen.findByText(/Two-step sign-in reset/)).toBeInTheDocument();
    expect(server.calls.some((c) => c.method === 'POST' && c.path === '/users/u1/reset-mfa')).toBe(true);
  });

  it('shows the reset link once it is issued', async () => {
    mount(ALL, [user('u1')]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Reset password/ }));
    expect(await screen.findByTestId('one-time-link')).toHaveTextContent('/accept-invite?token=reset9');
  });
});

describe('staff type', () => {
  const patched = (calls: { method: string; path: string; body?: Record<string, unknown> }[]) => calls.find((c) => c.method === 'PATCH')?.body;

  it('shows each user\'s staff type in the list, and a dash for a student or guardian account', async () => {
    mount(ALL, [user('t1', { staffType: 'teaching' }), user('n1', { staffType: 'non_teaching' }), user('s0'), user('g1', { personType: 'guardian' })]);
    expect(within(await row('Person t1')).getAllByText('Teaching staff').length).toBeGreaterThan(0);
    expect(within(await row('Person n1')).getAllByText('Non-teaching staff').length).toBeGreaterThan(0);
    expect(within(await row('Person s0')).getByText('Not set')).toBeInTheDocument();
    expect(within(await row('Person g1')).queryByText('Not set')).not.toBeInTheDocument();
  });

  it('offers the staff type when adding a user and sends it only when chosen', async () => {
    const server = mount(ALL, []);
    await userEvent.click(await screen.findByRole('button', { name: /Add user/ }));
    await userEvent.type(screen.getByLabelText(/Username/), 'gate1');
    await userEvent.type(screen.getByLabelText(/Display name/), 'Gate Guard');
    await userEvent.selectOptions(screen.getByLabelText('Staff type'), 'non_teaching');
    await userEvent.click(screen.getByRole('button', { name: /Add and get invite link/ }));
    await screen.findByTestId('one-time-link');
    expect(server.calls.find((c) => c.method === 'POST' && c.path === '/users')?.body).toMatchObject({ username: 'gate1', staffType: 'non_teaching' });
  });

  it('lets an account without a staff type stay without one, or be given one', async () => {
    const server = mount(ALL, [user('u1')]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Edit/ }));
    expect(screen.getByRole('option', { name: 'Not set' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(patched(server.calls)).toBeDefined());
    expect(patched(server.calls)).not.toHaveProperty('staffType');
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Edit/ }));
    await userEvent.selectOptions(screen.getByLabelText('Staff type'), 'teaching');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.calls.filter((c) => c.method === 'PATCH')).toHaveLength(2));
    expect(server.calls.filter((c) => c.method === 'PATCH')[1].body).toMatchObject({ staffType: 'teaching' });
  });

  const optionValues = () => within(screen.getByLabelText('Staff type')).getAllByRole('option').map((o) => (o as HTMLOptionElement).value);

  it('can switch a set staff type to the other one', async () => {
    const server = mount(ALL, [user('u1', { staffType: 'teaching' })]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Edit/ }));
    expect(screen.getByLabelText('Staff type')).toHaveValue('teaching');
    await userEvent.selectOptions(screen.getByLabelText('Staff type'), 'non_teaching');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(patched(server.calls)).toMatchObject({ staffType: 'non_teaching' }));
  });

  it('offers a clearing "Not set" only when editing an account that has a staff type', async () => {
    mount(ALL, [user('u1', { staffType: 'teaching' }), user('u2')]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Edit/ }));
    expect(optionValues()).toEqual(['not_set', 'teaching', 'non_teaching']);
    expect(screen.getByText(/Choose Not set to clear it again/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(await row('Person u2')).getByRole('button', { name: /^Edit/ }));
    expect(optionValues()).toEqual(['', 'teaching', 'non_teaching']);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(await screen.findByRole('button', { name: /Add user/ }));
    expect(optionValues()).toEqual(['', 'teaching', 'non_teaching']);
  });

  it('sends not_set when "Not set" is chosen, and the list then shows the account as not set', async () => {
    const server = mount(ALL, [user('u1', { staffType: 'teaching' })]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Edit/ }));
    await userEvent.selectOptions(screen.getByLabelText('Staff type'), 'not_set');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(patched(server.calls)).toMatchObject({ staffType: 'not_set' }));
    expect(await within(await row('Person u1')).findByText('Not set')).toBeInTheDocument();
  });

  it('never sends staffType on create unless a real type is chosen, and never not_set', async () => {
    const server = mount(ALL, []);
    await userEvent.click(await screen.findByRole('button', { name: /Add user/ }));
    await userEvent.type(screen.getByLabelText(/Username/), 'gate2');
    await userEvent.type(screen.getByLabelText(/Display name/), 'Gate Two');
    await userEvent.click(screen.getByRole('button', { name: /Add and get invite link/ }));
    await screen.findByTestId('one-time-link');
    expect(server.calls.find((c) => c.method === 'POST' && c.path === '/users')?.body).not.toHaveProperty('staffType');
  });

  it('sends nothing for staffType when a typed account is saved unchanged', async () => {
    const server = mount(ALL, [user('u1', { staffType: 'teaching' })]);
    await userEvent.click(within(await row('Person u1')).getByRole('button', { name: /^Edit/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(patched(server.calls)).toBeDefined());
    expect(patched(server.calls)).not.toHaveProperty('staffType');
  });

  it('hides the staff type for an account linked to a student or guardian', async () => {
    const server = mount(ALL, [user('g1', { personType: 'guardian' }), user('st1', { personType: 'student' })]);
    for (const name of ['Person g1', 'Person st1']) {
      await userEvent.click(within(await row(name)).getByRole('button', { name: /^Edit/ }));
      expect(screen.getByLabelText(/Display name/)).toBeInTheDocument();
      expect(screen.queryByLabelText('Staff type')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(server.calls.filter((c) => c.method === 'PATCH').length).toBeGreaterThan(0));
    }
    expect(server.calls.filter((c) => c.method === 'PATCH').every((c) => !('staffType' in (c.body ?? {})))).toBe(true);
  });

  it('shows the server\'s message under the field when it refuses the staff type', async () => {
    mount(ALL, [user('refused')]);
    await userEvent.click(within(await row('Person refused')).getByRole('button', { name: /^Edit/ }));
    await userEvent.selectOptions(screen.getByLabelText('Staff type'), 'teaching');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Only a staff account has a staff type/)).toBeInTheDocument();
  });
});

describe('accept invite page', () => {
  it('checks the password locally, then sends it with the token', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<AcceptInvitePage token="tok" submit={submit} />);
    await userEvent.type(screen.getByLabelText('New password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('at least 10');
    await userEvent.clear(screen.getByLabelText('New password'));
    await userEvent.type(screen.getByLabelText('New password'), 'a quiet morning walk');
    await userEvent.type(screen.getByLabelText('Type it again'), 'a quiet morning');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not the same');
    expect(submit).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Type it again'), ' walk');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByText('Your password is set')).toBeInTheDocument();
    expect(submit).toHaveBeenCalledWith(expect.any(String), 'tok', 'a quiet morning walk');
  });

  it('shows the server message when the link is used up', async () => {
    render(<AcceptInvitePage token="tok" submit={vi.fn().mockRejectedValue(new Error('This link is not valid any more.'))} />);
    await userEvent.type(screen.getByLabelText('New password'), 'a quiet morning walk');
    await userEvent.type(screen.getByLabelText('Type it again'), 'a quiet morning walk');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not valid any more');
  });

  it('explains an incomplete link', () => {
    render(<AcceptInvitePage token="" />);
    expect(screen.getByRole('alert')).toHaveTextContent('incomplete');
  });
});
