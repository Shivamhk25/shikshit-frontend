import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebSession } from '../../shell/web-session';
import { ShellApp } from '../../shell/ShellApp';

const ALL = ['aca.daily_diary.view', 'aca.daily_diary.create', 'aca.daily_diary.edit', 'aca.daily_diary.delete'];
const entry = { id: 'e1', classSectionId: 'm1', className: 'Class 5 A', date: '2026-11-20', subjectId: null, subjectName: null, period: null, taught: null, homework: 'Read chapter 3', homeworkDue: null, familyNote: null, teacherName: 'Asha Verma', createdAt: '2026-11-20T04:00:00Z', updatedAt: '2026-11-20T04:00:00Z' };
const dayClosed = { code: 'day_closed', detail: 'entry date 2026-11-20 is closed' };

type Call = { method: string; path: string; search: string; body?: unknown };

function mount(permissions: string[], o: { save?: number; remove?: number } = {}) {
  const calls: Call[] = [];
  const json = (status: number, body?: unknown) => new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const p = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: p, search: url.search, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    if (p === '/auth/refresh') return json(200, { accessToken: 'a1', accessTokenExpiresAt: new Date(Date.now() + 9e5).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 9e8).toISOString(), mustChangePassword: false });
    if (p === '/me/access')
      return json(200, {
        user: { id: 'u1', name: 'Asha', tier: 'tenant' }, tenant: { id: 't1', name: 'School', brand: { primary: '#1F3A5F' }, modules: ['aca'] }, permissions, scopes: {}, fieldMasks: {},
        workspace: { home: 'x', navigation: [{ screenId: 'daily_diary', label: 'Daily diary', order: 34 }] }, mobile: { tabs: [], features: [] }, approvals: { canApprove: [] }, version: 1,
      });
    if (p === '/class-section-mappings') return json(200, { items: [{ id: 'm1', className: 'Class 5', sectionName: 'A' }], page: { number: 1, size: 200, total: 1 } });
    if (p === '/daily-diary-entries' && method === 'GET') return json(200, { items: [entry], page: { number: 1, size: 25, total: 1 } });
    if (p === '/daily-diary-entries/e1' && method === 'PUT') return o.save ? json(o.save, dayClosed) : json(200, entry);
    if (p === '/daily-diary-entries/e1' && method === 'DELETE') return o.remove ? json(o.remove, dayClosed) : json(204);
    return json(200, { items: [], page: { number: 1, size: 200, total: 0 } });
  }) as typeof fetch;
  render(
    <MemoryRouter initialEntries={['/daily-diary-entries']}>
      <ShellApp session={createWebSession(fetchFn)} />
    </MemoryRouter>,
  );
  return calls;
}

describe('ACA-07 daily diary screen', () => {
  it('filters the list by class section and by date', async () => {
    const calls = mount(ALL);
    await screen.findByText('Read chapter 3');
    expect(screen.getByText('All day')).toBeInTheDocument();
    const section = screen.getByRole('combobox', { name: 'Class sections' });
    await screen.findByRole('option', { name: 'Class 5 (A)' });
    await userEvent.selectOptions(section, 'm1');
    await waitFor(() => expect(calls.some((c) => c.path === '/daily-diary-entries' && c.search.includes('classSectionId=m1'))).toBe(true));
    await userEvent.type(screen.getByLabelText('Date'), '2026-11-20');
    await waitFor(() => expect(calls.some((c) => c.path === '/daily-diary-entries' && c.search.includes('date=2026-11-20') && c.search.includes('classSectionId=m1'))).toBe(true));
  });

  it('says plainly that an entry can only be changed on its own day when saving is refused', async () => {
    mount(ALL, { save: 409 });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Class 5 A' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText('Entries can only be changed on their own day.')).toBeInTheDocument();
    expect(within(sheet).queryByText(dayClosed.detail)).not.toBeInTheDocument();
  });

  it('says the same when deleting a past entry is refused', async () => {
    mount(ALL, { remove: 409 });
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Class 5 A' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText('Entries can only be changed on their own day.')).toBeInTheDocument();
  });

  it('shows no add, edit or delete to someone who may only read', async () => {
    mount(['aca.daily_diary.view']);
    await screen.findByText('Read chapter 3');
    expect(screen.queryByRole('button', { name: /Add diary entry/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Class 5 A' })).not.toBeInTheDocument();
  });

  it('shows Not available without the diary permission', async () => {
    mount([]);
    expect(await screen.findByText('Not available')).toBeInTheDocument();
  });
});
