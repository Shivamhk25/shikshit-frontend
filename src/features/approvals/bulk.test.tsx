import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';
import type { Approval } from './approvalsApi';
import { approveEach } from './bulk';

const item = (id: string, o: Partial<Approval> = {}): Approval => ({
  id, typeKey: 'fee.concession', typeTitle: 'Fee concession', subjectId: 's', summary: `Request ${id}`, amount: null, requesterId: 'r', requesterName: 'Ravi Nair',
  status: 'pending', currentStep: 2, stepCount: 3, stepName: 'Principal', createdAt: new Date(Date.now() - 36e5).toISOString(), decidedAt: null, ...o,
});

function mount(o: { inbox?: Approval[]; canApprove?: string[]; inboxStatus?: number; failId?: string }) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input), 'http://x');
    const path = u.pathname.replace('/api/v1', '');
    calls.push({ method: init?.method ?? 'GET', path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (path === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (path === '/me/access')
      return json(200, { user: { id: 'me', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['wfl'] }, permissions: [], scopes: {}, fieldMasks: {}, workspace: { home: 'x', navigation: [{ screenId: 'approvals', label: 'Approvals', order: 1 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: o.canApprove ?? [] }, version: 1 });
    if (path === '/approvals') return o.inboxStatus ? json(o.inboxStatus, { code: 'forbidden', detail: 'No.' }) : json(200, { items: o.inbox ?? [], page: { number: 1, size: 20, total: (o.inbox ?? []).length } });
    const m = /^\/approvals\/([^/]+)\/approve$/.exec(path);
    if (m) return m[1] === o.failId ? json(409, { code: 'conflict', detail: 'This request has moved on.' }) : json(200, {});
    return json(404, {});
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/approvals']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return { calls };
}

describe('approvals inbox: bulk approve, type filter, access', () => {
  it('approveEach approves each at its own step and keeps going after a failure', async () => {
    const seen: unknown[] = [];
    const api = { approve: async (id: string, d: { step?: number }) => { seen.push([id, d.step]); if (id === 'b') throw new Error('Moved on.'); return {} as never; } };
    const r = await approveEach(api, [item('a'), item('b', { currentStep: 1 }), item('c')]);
    expect(seen).toEqual([['a', 2], ['b', 1], ['c', 2]]);
    expect(r.done).toBe(2);
    expect(r.failed.map((f) => f.message)).toEqual(['Moved on.']);
  });

  it('approves the ticked requests after one confirmation and reports the one that failed', async () => {
    const { calls } = mount({ inbox: [item('a1'), item('a2'), item('a3')], canApprove: ['fee.concession'], failId: 'a2' });
    await userEvent.click(await screen.findByRole('checkbox', { name: /Select Fee concession: Request a1/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Request a2/ }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve 2' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(calls.filter((c) => c.path.endsWith('/approve')).map((c) => c.body)).toEqual([{ step: 2 }, { step: 2 }]));
    expect(await screen.findByText('1 request was not approved.')).toBeInTheDocument();
    expect(screen.getByText(/Request a2: This request has moved on/)).toBeInTheDocument();
  });

  it('offers no tick box for a type the person cannot approve', async () => {
    mount({ inbox: [item('a1')], canApprove: [] });
    await screen.findByText('Request a1');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('filters this page by type, with counts', async () => {
    mount({ inbox: [item('a1'), item('a2'), item('l1', { typeKey: 'leave', typeTitle: 'Leave' })], canApprove: ['fee.concession', 'leave'] });
    await screen.findByText('Request a1');
    const group = screen.getByRole('group', { name: 'Filter this page by type' });
    expect(within(group).getByRole('button', { name: 'All 3' })).toBeInTheDocument();
    await userEvent.click(within(group).getByRole('button', { name: 'Leave 1' }));
    expect(screen.queryByText('Request a1')).not.toBeInTheDocument();
    expect(screen.getByText('Request l1')).toBeInTheDocument();
  });

  it('says plainly when the account may not use approvals', async () => {
    mount({ inboxStatus: 403 });
    expect(await screen.findByText('You do not have access to approvals')).toBeInTheDocument();
  });
});
