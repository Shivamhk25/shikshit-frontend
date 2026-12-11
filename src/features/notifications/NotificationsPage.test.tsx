import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsPage, PAGE_SIZE } from './NotificationsPage';
import { createNotificationsApi, type AppNotification } from './notificationsApi';

vi.mock('../../shell/AuthProvider', () => ({ useAuth: () => ({ session: { fetch: vi.fn() } }) }));

const note = (i: number, o: Partial<AppNotification> = {}): AppNotification => ({
  id: `n${i}`,
  kind: 'user.invited',
  title: `Title ${i}`,
  body: `Body ${i}`,
  link: null,
  createdAt: new Date(Date.now() - i * 60_000).toISOString(),
  readAt: null,
  ...o,
});

type Mode = 'ok' | 'forbidden' | 'fail';

function server(initial: AppNotification[], mode: { current: Mode } = { current: 'ok' }) {
  const items = [...initial];
  const calls: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace('/api/v1', '');
    calls.push(`${init?.method ?? 'GET'} ${path}${url.search}`);
    if (mode.current === 'forbidden') return json(403, { code: 'read_only_visit', detail: 'Read-only visit.' });
    if (mode.current === 'fail') return json(500, { code: 'internal', detail: 'Boom.' });
    if (path === '/me/notifications/read-all') {
      items.forEach((n) => (n.readAt ??= new Date().toISOString()));
      return new Response(null, { status: 204 });
    }
    const m = /^\/me\/notifications\/(.+)\/read$/.exec(path);
    if (m) {
      const n = items.find((x) => x.id === m[1]);
      if (n) n.readAt ??= new Date().toISOString();
      return new Response(null, { status: 204 });
    }
    const size = Number(url.searchParams.get('pageSize'));
    const num = Number(url.searchParams.get('page'));
    const pool = url.searchParams.get('unread') === 'true' ? items.filter((n) => !n.readAt) : items;
    return json(200, { items: pool.slice((num - 1) * size, num * size), page: { number: num, size, total: pool.length }, unreadCount: items.filter((n) => !n.readAt).length });
  });
  return { items, calls, api: createNotificationsApi({ fetch: fetchFn as unknown as typeof fetch }, '/api/v1') };
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function mount(s: ReturnType<typeof server>) {
  return render(
    <MemoryRouter initialEntries={['/notifications']}>
      <Routes>
        <Route path="/notifications" element={<NotificationsPage api={s.api} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('NotificationsPage', () => {
  it('shows a loading state, then the list with unread marked for screen readers', async () => {
    const s = server([note(1), note(2, { readAt: new Date().toISOString() })]);
    mount(s);
    expect(screen.getByLabelText('Loading notifications')).toBeTruthy();
    expect(await screen.findByText('Title 1')).toBeTruthy();
    expect(screen.getByText('Unread:')).toBeTruthy();
    expect(screen.getAllByText('Unread:')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('1 unread notification');
  });

  it('says "all caught up" when there is nothing', async () => {
    mount(server([]));
    expect(await screen.findByText('You are all caught up')).toBeTruthy();
    expect((screen.getByRole('button', { name: /Mark all as read/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows an error with Try again that loads the list', async () => {
    const mode = { current: 'fail' as Mode };
    const s = server([note(1)], mode);
    mount(s);
    expect(await screen.findByText('We could not load your notifications.')).toBeTruthy();
    mode.current = 'ok';
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Title 1')).toBeTruthy();
  });

  it('shows "not available" when the server refuses (read-only support visit)', async () => {
    mount(server([note(1)], { current: 'forbidden' }));
    expect(await screen.findByText('Notifications are not available here')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unread' })).toBeNull();
  });

  it('filters to unread and asks the server for it', async () => {
    const s = server([note(1), note(2, { readAt: new Date().toISOString() })]);
    mount(s);
    await screen.findByText('Title 2');
    await userEvent.click(screen.getByRole('button', { name: 'Unread' }));
    await waitFor(() => expect(screen.queryByText('Title 2')).toBeNull());
    expect(screen.getByText('Title 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unread' }).getAttribute('aria-pressed')).toBe('true');
    expect(s.calls.some((c) => c.includes('unread=true'))).toBe(true);
  });

  it('shows "Nothing unread" with a way back when every item is read', async () => {
    const s = server([note(1, { readAt: new Date().toISOString() })]);
    mount(s);
    await screen.findByText('Title 1');
    await userEvent.click(screen.getByRole('button', { name: 'Unread' }));
    expect(await screen.findByText('Nothing unread')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(await screen.findByText('Title 1')).toBeTruthy();
  });

  it('opens an item: marks it read and goes to its in-app link', async () => {
    const s = server([note(1, { link: '/users' })]);
    mount(s);
    await userEvent.click(await screen.findByRole('button', { name: /Title 1/ }));
    expect(await screen.findByTestId('where')).toHaveProperty('textContent', '/users');
    expect(s.calls).toContain('POST /me/notifications/n1/read');
  });

  it('does not follow an off-site link', async () => {
    const s = server([note(1, { link: 'https://evil.example/x' })]);
    mount(s);
    await userEvent.click(await screen.findByRole('button', { name: /Title 1/ }));
    await waitFor(() => expect(s.calls).toContain('POST /me/notifications/n1/read'));
    expect(screen.queryByTestId('where')).toBeNull();
    expect(screen.getByText('Title 1')).toBeTruthy();
  });

  it('marks all as read', async () => {
    const s = server([note(1), note(2)]);
    mount(s);
    await screen.findByText('Title 1');
    await userEvent.click(screen.getByRole('button', { name: /Mark all as read/ }));
    await waitFor(() => expect(screen.queryByText('Unread:')).toBeNull());
    expect(s.calls).toContain('POST /me/notifications/read-all');
    expect(screen.getByRole('status').textContent).toBe('No unread notifications');
  });

  it('pages through a long list', async () => {
    const many = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => note(i + 1));
    const s = server(many);
    mount(s);
    await screen.findByText('Title 1');
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(nav).getByText('Page 1 of 2')).toBeTruthy();
    expect((within(nav).getByRole('button', { name: /Newer/ }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(within(nav).getByRole('button', { name: /Older/ }));
    expect(await screen.findByText(`Title ${PAGE_SIZE + 1}`)).toBeTruthy();
    expect(screen.queryByText('Title 1')).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Pages' })).getByText('Page 2 of 2')).toBeTruthy();
  });
});
